import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { s3Upload, s3Download, encryptData, decryptData, s3UploadEncryptedMultipart, s3MultipartInitiate, s3PartUpload, s3MultipartComplete, s3MultipartAbort, bufToHex, gzipCompress } from "../../shared/s3Crypto.ts";
import { getM365Token, graphFetch, graphGet, graphGetAll, graphDownloadRange, graphGetDelta } from "../../shared/m365Graph.ts";

// Limites operacionais — evita estourar tempo/memória da função em tenants grandes
const MAX_FILE_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB — acima disso o arquivo é pulado e REPORTADO como pendência
const MAX_USERS = 200;                    // usuários por tenant
const MAX_DEPTH = 10;                     // profundidade de subpastas
const MAX_ITEMS_PER_SOURCE = 5000;        // total de itens por fonte SaaS
const RUN_BUDGET_MS = 4 * 60 * 1000;       // margem antes do limite de 5 min: pausa e persiste para retomar

// Aceleração de cópia: uploads simultâneos (a latência Graph->S3 domina
// o tempo total; paralelismo multiplica a vazão sem multiplicar o custo)
const PARALLEL_UPLOADS = 4;               // arquivos/e-mails copiados simultaneamente
const PARALLEL_PARTS = 3;                 // partes multipart simultâneas nos arquivos grandes (sem criptografia: a cadeia CBC é sequencial)

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) {
      return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
    }

    const body = await req.json().catch(() => ({}));
    const manualSourceId = body?.source_id;
    // Modo da execução: completo (padrão), incremental ou diferencial
    const backupMode = ['full', 'incremental', 'differential'].includes(body?.backup_mode)
      ? body.backup_mode : 'full';

    const clientId = Deno.env.get('M365_CLIENT_ID');
    const clientSecret = Deno.env.get('M365_CLIENT_SECRET');

    if (!clientId || !clientSecret) {
      return Response.json({
        success: false,
        error: 'M365_CLIENT_ID e M365_CLIENT_SECRET nao configurados. Registre o app Azure AD, conceda o consentimento admin e configure os secrets antes de executar backups SaaS.'
      }, { status: 200 });
    }

    // Modo retomada: continua apenas transferências grandes pendentes
    if (body?.resume_only) {
      const resumeResult = await resumePendingTransfers(base44, clientId, clientSecret);
      return Response.json({ success: true, ...resumeResult }, { status: 200 });
    }

    const deadline = Date.now() + RUN_BUDGET_MS;

    // Selecao de fontes: manual (uma fonte), todas conectadas, ou modo
    // continuacao — fontes pausadas por limite de tempo sao reexecutadas em
    // cadeia pelo workflow ate completar todo o volume
    let sources;
    let forcedMode = null;
    if (body?.continue_paused) {
      const recencyCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const runningSources = await base44.asServiceRole.entities.SaaSSource
        .filter({ last_backup_status: 'running' }, '-last_backup_at', 20);
      // Guarda de concorrencia: fonte com execucao iniciada ha menos de 5 min
      // esta com outro worker ativo e nao deve ser despachada em paralelo
      const activeHistories = await base44.asServiceRole.entities.BackupHistory
        .filter({ status: 'running' }, '-started_at', 50).catch(() => []);
      const activeSources = new Set((activeHistories || [])
        .filter(h => h.backup_job_id && h.started_at &&
          new Date(h.started_at).getTime() > Date.now() - 5 * 60 * 1000)
        .map(h => h.backup_job_id));
      sources = runningSources.filter(s =>
        s.status === 'connected' && s.tenant_id &&
        (s.last_backup_at || '') >= recencyCutoff &&
        !activeSources.has(s.id));
      // Retomada sempre incremental: pula pelo manifesto o que ja foi gravado
      forcedMode = 'incremental';
    } else {
      const filter = manualSourceId
        ? { id: manualSourceId, status: 'connected' }
        : { status: 'connected' };
      sources = await base44.asServiceRole.entities.SaaSSource.filter(filter, '-created_date', 50);
    }

    const results = [];

    for (const source of sources) {
      // Modo desta execucao: encadeamento forca incremental para nao reenviar
      const mode = forcedMode || backupMode;
      let history = null;
      try {
        if (!source.tenant_id) {
          throw new Error('Tenant ID nao configurado para esta fonte SaaS');
        }

        const storage = await base44.asServiceRole.entities.StorageConnection
          .get(source.destination_storage_id).catch(() => null);
        if (!storage) {
          throw new Error('Storage de destino nao encontrado');
        }
        if (storage.storage_type !== 's3_compatible') {
          throw new Error('O destino de backups SaaS deve ser um storage S3-Compatible (Wasabi, B2, AWS)');
        }

        let secondaryStorage = null;
        if (source.dr_replication_enabled && source.secondary_storage_connection_id) {
          secondaryStorage = await base44.asServiceRole.entities.StorageConnection
            .get(source.secondary_storage_connection_id).catch(() => null);
        }

        // Modo incremental/diferencial: carrega o manifesto-base do bucket
        const isDriveProvider = source.provider === 'onedrive' || source.provider === 'sharepoint';
        // Exchange usa manifesto sempre: cada execucao pula mensagens identicas
        // ja copiadas, garantindo que a rotina conclua dentro do limite de tempo
        const isExchange = source.provider === 'exchange_mail';
        let baseline = {};
        let hadLastfull = false;
        // Tokens delta do Graph (incremental forever): por drive, no manifesto
        // latest — permitem enumerar apenas as mudancas desde a ultima execucao
        let deltaBaseline = null;
        if (isDriveProvider && mode !== 'full') {
          if (mode === 'incremental') {
            const m = await loadManifest(storage, source, 'manifest-latest');
            baseline = m?.files || {};
            deltaBaseline = m?.delta || {};
          } else {
            const m = await loadManifest(storage, source, 'manifest-lastfull');
            baseline = m?.files || {};
            hadLastfull = !!m;
          }
        } else if (isExchange) {
          const m = await loadManifest(storage, source, 'manifest-latest');
          baseline = m?.files || {};
        }
        // Delta so na cadeia incremental (latest): diferencial compara contra o
        // ultimo completo e a varredura completa continua sendo a base correta
        const driveDeltaMap = (isDriveProvider && mode === 'incremental')
          ? (deltaBaseline || {})
          : null;

        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_backup_status: 'running',
          last_backup_at: new Date().toISOString(),
          last_error: ''
        });

        await base44.asServiceRole.entities.AuditLog.create({
          action: 'saas_backup_started',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Backup SaaS iniciado: ${source.provider} (${source.display_name || source.tenant_id})`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { provider: source.provider, tenant_id: source.tenant_id }
        }).catch(() => {});

        const now = new Date();
        history = await base44.asServiceRole.entities.BackupHistory.create({
          backup_job_id: source.id,
          client_id: source.client_id,
          storage_connection_id: source.destination_storage_id,
          run_type: mode === 'full' ? 'full' : mode,
          status: 'running',
          started_at: now.toISOString(),
        }).catch(() => null);

        const token = await getM365Token(source.tenant_id, clientId, clientSecret);

        // Scan pre-backup (so metadados, sem download): mede o volume total
        // desta execucao para alimentar a barra de progresso no painel
        let totals = null;
        if (isDriveProvider || isExchange) {
          try {
            const scanCtx = {
              items: 0, sizeBytes: 0, errors: [], skipped: [], pendingNotes: [],
              timedOut: false, baseline: baseline || {}, manifest: {}, unchanged: 0,
              scanOnly: true, totalItems: 0, totalBytes: 0, queue: [], removed: []
            };
            const scanDeadline = Date.now() + 90 * 1000;
            if (source.provider === 'onedrive') {
              await backupOneDrive(base44, token, storage, source, secondaryStorage, scanDeadline, baseline, scanCtx, null, driveDeltaMap);
            } else if (source.provider === 'sharepoint') {
              await backupSharePoint(base44, token, storage, source, secondaryStorage, scanDeadline, baseline, scanCtx, null, driveDeltaMap);
            } else {
              await backupExchangeMail(token, storage, source, secondaryStorage, scanDeadline, baseline, scanCtx);
            }
            if (!scanCtx.timedOut) totals = { items: scanCtx.totalItems, bytes: scanCtx.totalBytes };
          } catch (_e) { totals = null; }
          if (history?.id) {
            await base44.asServiceRole.entities.BackupHistory.update(history.id, {
              total_items: totals?.items || 0,
              total_bytes: totals?.bytes || 0
            }).catch(() => {});
          }
        }

        // Progresso ao vivo: callback com throttle atualiza o registro running
        const progress = history?.id
          ? {
              lastUpdate: 0,
              update: (fields) => base44.asServiceRole.entities.BackupHistory
                .update(history.id, fields).catch(() => {})
            }
          : null;

        let backupResult;
        switch (source.provider) {
          case 'onedrive':
            backupResult = await backupOneDrive(base44, token, storage, source, secondaryStorage, deadline, baseline, null, progress, driveDeltaMap);
            break;
          case 'exchange_mail':
            backupResult = await backupExchangeMail(token, storage, source, secondaryStorage, deadline, baseline, null, progress);
            break;
          case 'sharepoint':
            backupResult = await backupSharePoint(base44, token, storage, source, secondaryStorage, deadline, baseline, null, progress, driveDeltaMap);
            break;
          case 'teams':
            backupResult = await backupTeams(token, storage, source, secondaryStorage);
            break;
          default:
            throw new Error(`Provider ${source.provider} nao suportado`);
        }

        if (backupResult.items_count === 0 && (backupResult.errors?.length || backupResult.skipped?.length)) {
          const detail = [...(backupResult.errors || []), ...(backupResult.skipped || [])].join(' | ');
          throw new Error(`Backup gravou 0 itens. ${detail}`);
        }

        // Salva o manifesto de mudanças no bucket (merge com a base): mesmo em
        // pausa por tempo o progresso fica persistido, para a retomada em
        // cadeia nao reenviar o que ja foi gravado
        const saveManifestNow = isDriveProvider || isExchange;
        if (saveManifestNow) {
          try {
            console.log('[manifest] modo:', mode, '| itens:', backupResult.items_count,
              '| entradas_manifesto:', Object.keys(backupResult.manifest || {}).length,
              '| inalterados:', backupResult.unchanged,
              '| baseline:', Object.keys(baseline || {}).length);
            const files = { ...(baseline || {}), ...(backupResult.manifest || {}) };
            // Itens removidos no tenant (delta): saem do manifesto para a
            // cadeia incremental nao carregar fantasmas para sempre
            (backupResult.removed || []).forEach(k => { delete files[k]; });
            const manifestData = {
              version: 1,
              updated_at: new Date().toISOString(),
              folder: backupResult.backup_path,
              mode,
              files
            };
            // Tokens delta por drive: apenas na cadeia incremental (latest);
            // execucao pausada NAO avanca o token — o que ficou na fila precisa
            // ser enumerado de novo na retomada
            if (driveDeltaMap) {
              manifestData.delta = { ...(driveDeltaMap || {}), ...(backupResult.delta_links || {}) };
            }
            await saveManifest(storage, source, secondaryStorage, 'manifest-latest', manifestData);
            if ((mode === 'full' || !hadLastfull) && !backupResult.timed_out) {
              // A base diferencial nunca herda tokens da cadeia incremental
              await saveManifest(storage, source, secondaryStorage, 'manifest-lastfull', { ...manifestData, delta: undefined });
            }
          } catch (mErr) {
            (backupResult.errors = backupResult.errors || []).push(`manifesto: ${mErr.message}`);
          }
        }

        const completedAt = new Date();
        const durationMs = completedAt.getTime() - now.getTime();

        const pendingNotes = backupResult.pending_notes || [];
        const issueMsgs = [
          ...(backupResult.errors || []),
          ...(backupResult.skipped || []).map(s => `Arquivo ignorado: ${s}`),
          ...pendingNotes.map(p => `Arquivo grande em andamento (retomada automática): ${p}`),
        ];
        // Erros reais ficam em vermelho no painel; arquivos grandes em
        // andamento NAO sao erro — viram status "executando" + barra de
        // progresso no cartao da fonte
        const realErrorMsgs = [
          ...(backupResult.errors || []),
          ...(backupResult.skipped || []).map(s => `Arquivo ignorado: ${s}`),
        ];
        const errorSummary = realErrorMsgs.length > 0
          ? `${realErrorMsgs.length} pendência(s): ${realErrorMsgs.slice(0, 3).join(' | ')}${realErrorMsgs.length > 3 ? ' …' : ''}`
          : '';
        if (backupResult.timed_out && issueMsgs.length === 0) {
          issueMsgs.push('Execução pausada por limite de tempo — o restante continua na próxima execução');
        }
        const hasIssues = issueMsgs.length > 0;
        const issueSummary = hasIssues
          ? `${issueMsgs.length} pendência(s): ${issueMsgs.slice(0, 3).join(' | ')}${issueMsgs.length > 3 ? ' …' : ''}`
          : '';

        await base44.asServiceRole.entities.BackupHistory.update(history?.id, {
          status: hasIssues ? 'partial' : 'success',
          completed_at: completedAt.toISOString(),
          duration_ms: durationMs,
          files_backed_up: backupResult.items_count,
          size_mb: backupResult.size_mb,
          backup_file_path: backupResult.backup_path,
          error_message: issueSummary.slice(0, 500)
        });

        // Pausa por tempo mantem o status "running": o workflow de continuacao
        // reexecuta esta fonte em cadeia ate completar todo o volume
        const sourceUpdate = {
          last_backup_status: (backupResult.timedOut || pendingNotes.length > 0) ? 'running' : 'success',
          last_error: errorSummary.slice(0, 500)
        };
        if (backupResult.items_count > 0) {
          sourceUpdate.items_backed_up = backupResult.items_count;
          sourceUpdate.storage_used_mb = backupResult.size_mb;
        }
        await base44.asServiceRole.entities.SaaSSource.update(source.id, sourceUpdate);

        await base44.asServiceRole.entities.AuditLog.create({
          action: 'saas_backup_success',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Backup SaaS concluido: ${backupResult.items_count} itens, ${backupResult.size_mb} MB`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { items_count: backupResult.items_count, size_mb: backupResult.size_mb, provider: source.provider }
        }).catch(() => {});

        results.push({
          source_id: source.id,
          provider: source.provider,
          success: true,
          items_count: backupResult.items_count,
          size_mb: backupResult.size_mb,
          has_issues: hasIssues,
          timed_out: !!backupResult.timedOut,
          issue_summary: issueSummary
        });
      } catch (error) {
        if (history) {
          await base44.asServiceRole.entities.BackupHistory.update(history.id, {
            status: 'failed',
            completed_at: new Date().toISOString(),
            error_message: String(error.message || '').slice(0, 500)
          }).catch(() => {});
        }
        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_backup_status: 'failed',
          last_error: error.message
        }).catch(() => {});
        await base44.asServiceRole.entities.AuditLog.create({
          action: 'saas_backup_failed',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Backup SaaS falhou: ${error.message}`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { error: error.message, provider: source.provider }
        }).catch(() => {});
        results.push({
          source_id: source.id,
          provider: source.provider,
          success: false,
          error: error.message
        });
      }
    }

    return Response.json({
      success: true,
      dispatched: results.length,
      still_running: results.filter(r => r.timed_out).length,
      results
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

// Helpers Graph (getM365Token, graphFetch, graphGet, graphGetAll, graphGetDelta)
// importados de ../../shared/m365Graph.ts

// ============================================================
// Manifesto de mudanças (modo incremental/diferencial): JSON salvo
// junto dos backups no próprio bucket, cifrado quando a fonte usa
// criptografia. Registra ETag/tamanho/local de cada item copiado.
// ============================================================
function manifestDir(source) {
  return `saas/${source.provider}/${source.tenant_id}/_manifests`;
}

async function saveManifest(storage, source, secondaryStorage, name, manifest) {
  const enc = !!(source.encryption_enabled && source.encryption_password);
  const key = `${manifestDir(source)}/${name}.json${enc ? '.enc' : ''}`;
  const json = JSON.stringify(manifest);
  const bytes = enc
    ? await encryptData(new TextEncoder().encode(json), source.encryption_password)
    : new TextEncoder().encode(json);
  const ok = await s3Upload(storage.endpoint, storage.region, storage.bucket,
    storage.access_key_id, storage.secret_access_key, key, bytes);
  if (ok && secondaryStorage) {
    await s3Upload(secondaryStorage.endpoint, secondaryStorage.region, secondaryStorage.bucket,
      secondaryStorage.access_key_id, secondaryStorage.secret_access_key, key, bytes).catch(() => {});
  }
}

async function loadManifest(storage, source, name) {
  const enc = !!(source.encryption_enabled && source.encryption_password);
  const key = `${manifestDir(source)}/${name}.json${enc ? '.enc' : ''}`;
  let data;
  try {
    data = await s3Download(storage.endpoint, storage.region, storage.bucket,
      storage.access_key_id, storage.secret_access_key, key);
  } catch (_e) { return null; }
  try {
    const json = enc
      ? new TextDecoder().decode(await decryptData(data, source.encryption_password))
      : new TextDecoder().decode(data);
    return JSON.parse(json);
  } catch (_e) { return null; }
}

function safeSegment(segment) {
  return String(segment || '').replace(/[^a-zA-Z0-9@._\-\u00C0-\u017F ]/g, '_').trim().slice(0, 120) || 'sem_nome';
}

// ============================================================
// Upload com criptografia opcional + replicação DR
// ============================================================
const MULTIPART_THRESHOLD_BYTES = 16 * 1024 * 1024; // acima disso: multipart cifrado em blocos (limite de memoria)

async function uploadWithOptionalEncryption(storage, objectKey, fileData, source, secondaryStorage) {
  let dataToUpload = fileData;
  let finalObjectKey = objectKey;

  if (source.encryption_enabled && source.encryption_password) {
    finalObjectKey = objectKey + '.enc';

    // Arquivos grandes: cifra e envia em blocos de 8 MB — evita duplicar
    // o arquivo inteiro na memoria do worker
    if (fileData.byteLength > MULTIPART_THRESHOLD_BYTES) {
      return await s3UploadEncryptedMultipart(
        storage.endpoint, storage.region, storage.bucket,
        storage.access_key_id, storage.secret_access_key,
        finalObjectKey, fileData, source.encryption_password,
        secondaryStorage
      );
    }

    dataToUpload = await encryptData(fileData, source.encryption_password);
  }

  const primaryOk = await s3Upload(
    storage.endpoint, storage.region, storage.bucket,
    storage.access_key_id, storage.secret_access_key,
    finalObjectKey, dataToUpload
  );

  if (secondaryStorage && primaryOk) {
    await s3Upload(
      secondaryStorage.endpoint, secondaryStorage.region, secondaryStorage.bucket,
      secondaryStorage.access_key_id, secondaryStorage.secret_access_key,
      finalObjectKey, dataToUpload
    ).catch(() => {});
  }

  return primaryOk;
}

// ============================================================
// Upload de arquivo do drive direto para o S3.
// Ate 64 MB: baixa inteiro e usa o caminho em buffer (mais rapido).
// Acima disso: multipart RETOMAVEL — o progresso (offset, ETags,
// cadeia CBC) e persistido em SaaSLargeTransfer a cada janela de
// partes, entao a transferencia sobrevive ao limite de 5 min da
// funcao e continua na proxima execucao ate completar (10 GB/arquivo)
// ============================================================
const STREAM_THRESHOLD_BYTES = 64 * 1024 * 1024; // abaixo disso: buffer em memoria (mais rapido); acima: multipart retomavel
const STREAM_CHUNK_BYTES = 8 * 1024 * 1024; // >= 5 MB (minimo S3 por parte) e multiplo de 16 (AES-CBC)

function concatU8(a, b) {
  const result = new Uint8Array(a.byteLength + b.byteLength);
  result.set(a, 0);
  result.set(b, a.byteLength);
  return result;
}

function hexToU8(hex) {
  const clean = String(hex || '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function uploadDriveItem(base44, storage, accessToken, driveId, itemId, fileName, totalBytes, objectKey, source, secondaryStorage, deadline) {
  if (totalBytes <= STREAM_THRESHOLD_BYTES) {
    const contentUrl = `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${itemId}/content`;
    const fileResp = await fetch(contentUrl, { headers: { 'Authorization': `Bearer ${accessToken}` } });
    if (!fileResp.ok) throw new Error(`Graph download falhou (${fileResp.status})`);
    const fileData = await fileResp.arrayBuffer();
    return await uploadWithOptionalEncryption(storage, objectKey, fileData, source, secondaryStorage);
  }
  return await uploadLargeFileResumable(base44, storage, accessToken, driveId, itemId, fileName, totalBytes, objectKey, source, secondaryStorage, deadline, null);
}

// Upload multipart retomavel de arquivo grande (Graph -> S3), com a
// cadeia de criptografia AES-256-CBC preservada entre execucoes.
// Sem criptografia as partes sao enviadas em janelas paralelas de 3
// (download Graph + upload S3 simultaneos); com criptografia a cadeia
// CBC exige sequencia e a janela e de 1 parte. O estado e persistido
// a cada janela concluida — worker morto no meio reenvia so a janela.
async function uploadLargeFileResumable(base44, storage, accessToken, driveId, itemId, fileName, totalBytes, plainObjectKey, source, secondaryStorage, deadline, existingState) {
  const encrypt = !!(source.encryption_enabled && source.encryption_password);
  let state = existingState || null;

  if (!state) {
    const found = await base44.asServiceRole.entities.SaaSLargeTransfer
      .filter({ source_id: source.id, item_id: itemId, status: 'pending' }, '-created_date', 1);
    state = found[0] || null;
    // Guarda de concorrencia: estado atualizado ha menos de 25s indica outro
    // worker ativo neste arquivo — nao disputa, apenas marca como pausado
    if (state && Date.now() - new Date(state.updated_date || 0).getTime() < 25000) {
      return { paused: true, file_name: state.file_name, progress_mb: Math.round((state.next_offset || 0) / (1024 * 1024)) };
    }
  }

  if (!state) {
    const finalKey = encrypt ? plainObjectKey + '.enc' : plainObjectKey;
    const uploadId = await s3MultipartInitiate(storage.endpoint, storage.region, storage.bucket,
      storage.access_key_id, storage.secret_access_key, finalKey);
    let secondaryUploadId = null;
    if (secondaryStorage) {
      secondaryUploadId = await s3MultipartInitiate(secondaryStorage.endpoint, secondaryStorage.region,
        secondaryStorage.bucket, secondaryStorage.access_key_id, secondaryStorage.secret_access_key, finalKey).catch(() => null);
    }
    state = await base44.asServiceRole.entities.SaaSLargeTransfer.create({
      source_id: source.id,
      client_id: source.client_id,
      provider: source.provider,
      storage_id: storage.id,
      drive_id: driveId,
      item_id: itemId,
      file_name: fileName || '',
      object_key: finalKey,
      total_bytes: totalBytes,
      upload_id: uploadId,
      next_offset: 0,
      part_count: 0,
      etags: [],
      secondary_upload_id: secondaryUploadId,
      secondary_etags: [],
      chain_iv: null,
      encrypted: encrypt,
      fail_count: 0,
      status: 'pending'
    });
  }

  const etags = Array.isArray(state.etags) ? [...state.etags] : [];
  const secEtags = Array.isArray(state.secondary_etags) ? [...state.secondary_etags] : [];
  const secActive = !!(state.secondary_upload_id && secondaryStorage);
  const resuming = (state.part_count || 0) > 0;

  let cryptoKey = null;
  let chainIv = null;
  if (encrypt) {
    const keyHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source.encryption_password));
    cryptoKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-CBC' }, false, ['encrypt']);
    if (state.chain_iv) {
      chainIv = hexToU8(state.chain_iv);
    } else if (resuming) {
      throw new Error('Estado de retomada sem IV da cadeia de criptografia — transferência corrompida');
    } else {
      chainIv = crypto.getRandomValues(new Uint8Array(16));
    }
  }
  // IV do arquivo: prefixo da primeira parte cifrada
  const prefixIv = chainIv;

  const contentUrl = `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${itemId}/content`;
  let offset = state.next_offset || 0;
  let partNumber = state.part_count || 0;

  try {
    while (offset < totalBytes) {
      if (deadline && Date.now() > deadline) {
        // progresso ja persistido: a retomada continua do proximo byte
        return { paused: true, file_name: state.file_name, progress_mb: Math.round(offset / (1024 * 1024)) };
      }

      // Janela de partes: sem criptografia varias partes sao baixadas do
      // Graph e enviadas ao S3 em paralelo; com criptografia a cadeia CBC
      // e sequencial e a janela tem uma unica parte
      const windowSize = encrypt ? 1 : PARALLEL_PARTS;
      const batch = [];
      let winOffset = offset;
      while (batch.length < windowSize && winOffset < totalBytes) {
        const len = Math.min(STREAM_CHUNK_BYTES, totalBytes - winOffset);
        batch.push({ start: winOffset, len, idx: partNumber + batch.length });
        winOffset += len;
      }

      const uploadedParts = await Promise.all(batch.map(async (b) => {
        const isLast = b.start + b.len >= totalBytes;
        const chunk = await graphDownloadRange(accessToken, contentUrl, b.start, b.start + b.len - 1, totalBytes);

        let partData;
        if (encrypt) {
          let ciphertext = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: chainIv }, cryptoKey, chunk);
          if (!isLast) {
            // blocos intermediarios descartam o padding do WebCrypto,
            // mantendo a cadeia CBC identica ao encryptData
            ciphertext = ciphertext.slice(0, b.len);
            chainIv = new Uint8Array(ciphertext.slice(b.len - 16, b.len));
          }
          partData = b.idx === 0
            ? concatU8(prefixIv, new Uint8Array(ciphertext))
            : new Uint8Array(ciphertext);
        } else {
          partData = new Uint8Array(chunk);
        }

        const etag = await s3PartUpload(storage.endpoint, storage.region, storage.bucket,
          storage.access_key_id, storage.secret_access_key, state.object_key, state.upload_id, b.idx + 1, partData);
        let secEtag = null;
        if (secActive) {
          secEtag = await s3PartUpload(secondaryStorage.endpoint, secondaryStorage.region,
            secondaryStorage.bucket, secondaryStorage.access_key_id, secondaryStorage.secret_access_key,
            state.object_key, state.secondary_upload_id, b.idx + 1, partData).catch(() => null);
        }
        return { etag, secEtag };
      }));

      for (const p of uploadedParts) {
        etags.push(p.etag);
        if (secActive) secEtags.push(p.secEtag);
      }
      offset = winOffset;
      partNumber += batch.length;
      await base44.asServiceRole.entities.SaaSLargeTransfer.update(state.id, {
        next_offset: offset,
        part_count: partNumber,
        etags,
        secondary_etags: secEtags,
        chain_iv: encrypt ? bufToHex(chainIv) : null,
        fail_count: 0
      });
    }

    await s3MultipartComplete(storage.endpoint, storage.region, storage.bucket,
      storage.access_key_id, storage.secret_access_key, state.object_key, state.upload_id, etags);
    if (secActive && secEtags.length === partNumber && secEtags.every(t => t)) {
      await s3MultipartComplete(secondaryStorage.endpoint, secondaryStorage.region,
        secondaryStorage.bucket, secondaryStorage.access_key_id, secondaryStorage.secret_access_key,
        state.object_key, state.secondary_upload_id, secEtags).catch(() => {});
    }
    await base44.asServiceRole.entities.SaaSLargeTransfer.delete(state.id).catch(() => {});
    return true;
  } catch (e) {
    const failCount = (state.fail_count || 0) + 1;
    await base44.asServiceRole.entities.SaaSLargeTransfer.update(state.id, { fail_count: failCount }).catch(() => {});
    if (failCount >= 5) {
      await s3MultipartAbort(storage.endpoint, storage.region, storage.bucket,
        storage.access_key_id, storage.secret_access_key, state.object_key, state.upload_id).catch(() => {});
      if (secActive) {
        await s3MultipartAbort(secondaryStorage.endpoint, secondaryStorage.region,
          secondaryStorage.bucket, secondaryStorage.access_key_id, secondaryStorage.secret_access_key,
          state.object_key, state.secondary_upload_id).catch(() => {});
      }
      await base44.asServiceRole.entities.SaaSLargeTransfer.delete(state.id).catch(() => {});
      throw new Error(`Transferência de ${state.file_name || 'arquivo'} descartada após ${failCount} falhas: ${e.message}`);
    }
    throw e;
  }
}

// Modo retomada (resume_only): continua transferências grandes pendentes
async function resumePendingTransfers(base44, clientId, clientSecret) {
  const allStates = await base44.asServiceRole.entities.SaaSLargeTransfer
    .filter({ status: 'pending' }, 'created_date', 20);
  if (!allStates.length) {
    return { pending: 0, completed: 0, remaining: 0, time_up: false };
  }
  // Guarda de concorrencia: estados atualizados ha menos de 25s estao com
  // outro worker ativo (encadeamento continuo) e ficam para a proxima rodada
  const states = allStates.filter(st =>
    Date.now() - new Date(st.updated_date || 0).getTime() > 25000);

  const deadline = Date.now() + RUN_BUDGET_MS;
  let completed = 0;
  let timeUp = false;

  const bySource = new Map();
  for (const st of states) {
    if (!bySource.has(st.source_id)) bySource.set(st.source_id, []);
    bySource.get(st.source_id).push(st);
  }

  outer: for (const [sourceId, list] of bySource) {
    const source = await base44.asServiceRole.entities.SaaSSource.get(sourceId).catch(() => null);
    if (!source || source.status !== 'connected' || !source.tenant_id) continue;
    const storage = await base44.asServiceRole.entities.StorageConnection.get(list[0].storage_id).catch(() => null);
    if (!storage || storage.storage_type !== 's3_compatible') continue;
    let secondaryStorage = null;
    if (source.dr_replication_enabled && source.secondary_storage_connection_id) {
      secondaryStorage = await base44.asServiceRole.entities.StorageConnection
        .get(source.secondary_storage_connection_id).catch(() => null);
    }
    let token = null;
    try {
      token = await getM365Token(source.tenant_id, clientId, clientSecret);
    } catch (_e) { continue; }

    for (const st of list) {
      if (Date.now() > deadline) { timeUp = true; break outer; }
      try {
        const res = await uploadLargeFileResumable(base44, storage, token, st.drive_id, st.item_id,
          st.file_name, st.total_bytes, st.object_key, source, secondaryStorage, deadline, st);
        if (res === true) {
          completed++;
          await base44.asServiceRole.entities.SaaSSource.update(source.id, {
            items_backed_up: (source.items_backed_up || 0) + 1,
            storage_used_mb: Math.round(((source.storage_used_mb || 0) + st.total_bytes / (1024 * 1024)) * 100) / 100,
            last_backup_status: 'success',
            last_error: '',
            last_backup_at: new Date().toISOString()
          }).catch(() => {});
          await base44.asServiceRole.entities.AuditLog.create({
            action: 'saas_large_file_completed',
            entity_type: 'SaaSSource',
            entity_id: source.id,
            client_id: source.client_id,
            description: `Arquivo grande concluído por retomada: ${st.file_name} (${Math.round(st.total_bytes / (1024 * 1024))} MB)`,
            user_email: 'system',
            user_role: 'admin',
            metadata: { file_name: st.file_name, object_key: st.object_key }
          }).catch(() => {});
        } else if (res && res.paused) {
          timeUp = true;
          break outer;
        }
      } catch (_e) {
        // falha contabilizada no fail_count do estado; segue para a próxima
      }
    }
  }

  const after = await base44.asServiceRole.entities.SaaSLargeTransfer
    .filter({ status: 'pending' }, 'created_date', 100).catch(() => []);
  // Fontes que ainda tem arquivos grandes pendentes permanecem "running"
  // (executando) no painel, em vez de constar como concluidas
  const stillPendingSources = [...new Set(after.map(st => st.source_id).filter(Boolean))];
  for (const sid of stillPendingSources) {
    await base44.asServiceRole.entities.SaaSSource.update(sid, {
      last_backup_status: 'running'
    }).catch(() => {});
  }
  return { pending: states.length, completed, remaining: after.length, time_up: timeUp };
}

// Atualiza (com throttle de 5s) o registro de progresso do backup em curso
async function maybeUpdateProgress(ctx) {
  if (!ctx.progress?.update) return;
  const now = Date.now();
  if (now - (ctx.progress.lastUpdate || 0) < 5000) return;
  ctx.progress.lastUpdate = now;
  await ctx.progress.update({
    files_backed_up: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100
  });
}

// Copia um arquivo de drive novo/alterado (respeitando o manifesto
// incremental) e atualiza o contexto da execucao.
// Retorna 'unchanged' | 'uploaded' | 'paused' | 'failed' | 'scanned'.
async function copyDriveFileItem(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, item, objectKey, deadline) {
  const mKey = `${driveId}/${item.id}`;
  const itemEtag = item.eTag || item.etag || '';
  const base = (ctx.baseline || {})[mKey];
  if (base && base.etag && itemEtag && base.etag === itemEtag && base.size === item.size) {
    ctx.manifest[mKey] = base;
    ctx.unchanged++;
    return 'unchanged';
  }
  // Modo scan (pre-backup): conta no total sem copiar
  if (ctx.scanOnly) {
    ctx.totalItems++;
    ctx.totalBytes += item.size || 0;
    return 'scanned';
  }
  const res = await uploadDriveItem(base44, storage, accessToken, driveId, item.id, item.name, item.size, objectKey, source, secondaryStorage, deadline);
  if (res === true) {
    ctx.items++;
    ctx.sizeBytes += item.size;
    ctx.manifest[mKey] = { etag: itemEtag, size: item.size, key: objectKey };
    await maybeUpdateProgress(ctx);
    return 'uploaded';
  }
  if (res && res.paused) {
    (ctx.pendingNotes = ctx.pendingNotes || []).push(item.name);
    ctx.timedOut = true;
    return 'paused';
  }
  return 'failed';
}

// ============================================================
// Fila de copias paralelas: a varredura (walk/delta) empilha tarefas
// e workers drenam com N uploads simultaneos. Cada tarefa captura o
// proprio item/erro; a fila pertence ao contexto da execucao.
// ============================================================
async function drainCopyQueue(ctx, deadline) {
  const worker = async () => {
    while (ctx.queue && ctx.queue.length > 0) {
      if (ctx.timedOut) return;
      if ((ctx.scanOnly ? ctx.totalItems : ctx.items) >= MAX_ITEMS_PER_SOURCE) return;
      if (deadline && Date.now() > deadline) { ctx.timedOut = true; return; }
      const task = ctx.queue.shift();
      try {
        await task();
      } catch (e) {
        if (ctx.errors && ctx.errors.length < 5) ctx.errors.push(e.message);
      }
    }
  };
  const n = Math.min(PARALLEL_UPLOADS, Math.max(1, ctx.queue.length));
  await Promise.all(Array.from({ length: n }, worker));
}

// Caminho relativo de um item vindo da consulta delta, derivado do
// parentReference.path do Graph (ex: "/drive/root:/Docs/Projeto")
function deltaItemRelPath(item) {
  const p = String(item?.parentReference?.path || '');
  const idx = p.indexOf('root:');
  if (idx === -1) return '';
  const rel = p.slice(idx + 5).replace(/^\//, '');
  return rel.split('/').map(safeSegment).filter(Boolean).join('/');
}

// Enumera as mudancas de um drive via delta do Graph (incremental
// forever): em vez de varrer todas as pastas, o token devolve apenas
// itens criados/alterados/removidos desde a ultima execucao.
// Retorna o novo deltaLink (string), ou null quando a consulta falhou
// e o chamador deve cair para a varredura completa. Itens removidos
// saem do manifesto (ctx.removed).
async function copyDriveDelta(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, deltaLink, userPrefix, deadline) {
  const startUrl = deltaLink
    || `/drives/${driveId}/root/delta?$select=id,name,size,file,folder,eTag,parentReference,deleted&$top=200`;
  let delta;
  try {
    delta = await graphGetDelta(accessToken, startUrl);
  } catch (_e) {
    // token expirado/invalido: a varredura completa cobre este drive
    return null;
  }

  for (const item of delta.items) {
    if (ctx.timedOut) break;
    if ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length >= MAX_ITEMS_PER_SOURCE) break;
    if (deadline && Date.now() > deadline) { ctx.timedOut = true; break; }

    const mKey = `${driveId}/${item.id}`;
    // Item excluido no tenant: sai do manifesto incremental
    if (item.deleted) {
      (ctx.removed = ctx.removed || []).push(mKey);
      continue;
    }
    if (!item.file) continue;
    if ((item.size || 0) > MAX_FILE_BYTES) {
      if (ctx.skipped && ctx.skipped.length < 20) {
        ctx.skipped.push(`${userPrefix}/${item.name} (${Math.round(item.size / (1024 * 1024 * 1024) * 100) / 100} GB)`);
      }
      continue;
    }

    const relPath = deltaItemRelPath(item);
    const objectKey = `${userPrefix}${relPath ? '/' + relPath : ''}/${safeSegment(item.name)}`;
    // ETag-skip e contagem do scan acontecem dentro de copyDriveFileItem;
    // a copia em si entra na fila paralela
    ctx.queue.push(async () => {
      const st = await copyDriveFileItem(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, item, objectKey, deadline);
      if (st === 'failed' && ctx.errors.length < 5) {
        ctx.errors.push(`Upload falhou (S3 rejeitou): ${objectKey}`);
      }
    });
  }
  return delta.deltaLink;
}

// ============================================================
// Backup OneDrive (todos os usuarios do tenant, com subpastas)
// ============================================================
async function backupOneDrive(base44, accessToken, storage, source, secondaryStorage, deadline, baseline, inCtx, progress, deltaMap) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/onedrive/${source.tenant_id}/${datePart}`;
  const ctx = inCtx || { items: 0, sizeBytes: 0, errors: [], skipped: [], pendingNotes: [], timedOut: false, baseline: baseline || {}, manifest: {}, unchanged: 0, progress: progress || null, queue: [], removed: [] };

  // Escopo: se houver pastas selecionadas, faz backup apenas delas
  const selection = Array.isArray(source.folder_selection)
    ? source.folder_selection.filter(s => s?.user_id && s?.folder_id)
    : [];
  if (selection.length > 0) {
    const driveCache = new Map();
    const getDrive = async (userId) => {
      if (!driveCache.has(userId)) {
        const driveResp = await graphGet(accessToken, `/users/${userId}/drive`);
        driveCache.set(userId, driveResp?.id || null);
      }
      return driveCache.get(userId);
    };

    // Arquivos soltos na raiz do drive tambem entram no backup
    // (pastas nao selecionadas continuam fora do escopo)
    const rootUsers = new Map();
    for (const sel of selection) rootUsers.set(sel.user_id, sel.user_email);
    // Usuarios marcados como "inteiro" ja tem a raiz coberta pela varredura completa
    const wholeUsers = new Set(selection.filter(s => s.folder_id === 'root').map(s => s.user_id));
    for (const [selUserId, selUserEmail] of rootUsers) {
      if (wholeUsers.has(selUserId)) continue;
      if ((ctx.scanOnly ? ctx.totalItems : ctx.items) >= MAX_ITEMS_PER_SOURCE || ctx.timedOut) break;
      try {
        const driveId = await getDrive(selUserId);
        if (!driveId) {
          if (ctx.errors.length < 5) ctx.errors.push(`raiz: drive do usuario ${selUserEmail || selUserId} inacessivel`);
          continue;
        }
        const rootPrefix = `${basePath}/${safeSegment(selUserEmail || selUserId)}`;
        const rootItems = await graphGetAll(accessToken,
          `/drives/${driveId}/root/children?$select=id,name,size,file,folder,eTag&$top=200`);
        for (const item of rootItems) {
          if ((ctx.scanOnly ? ctx.totalItems : ctx.items) >= MAX_ITEMS_PER_SOURCE || ctx.timedOut) break;
          if (!item.file) continue;
          if (item.size > MAX_FILE_BYTES) {
            if (ctx.skipped.length < 20) {
              ctx.skipped.push(`${rootPrefix}/${item.name} (${Math.round(item.size / (1024 * 1024 * 1024) * 100) / 100} GB)`);
            }
            continue;
          }
          const objectKey = `${rootPrefix}/${safeSegment(item.name)}`;
          try {
            const st = await copyDriveFileItem(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, item, objectKey, deadline);
            if (st === 'paused') break;
            if (st === 'failed' && ctx.errors.length < 5) {
              ctx.errors.push(`Upload falhou (S3 rejeitou): ${objectKey}`);
            }
          } catch (e) {
            if (ctx.errors.length < 5) ctx.errors.push(`${objectKey}: ${e.message}`);
          }
        }
      } catch (e) {
        if (ctx.errors.length < 5) ctx.errors.push(`raiz ${selUserEmail || selUserId}: ${e.message}`);
      }
    }

    for (const sel of selection) {
      if ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length >= MAX_ITEMS_PER_SOURCE) break;
      try {
        const driveId = await getDrive(sel.user_id);
        if (!driveId) {
          if (ctx.errors.length < 5) ctx.errors.push(`pasta ${sel.path || sel.folder_id}: drive do usuario ${sel.user_email || sel.user_id} inacessivel`);
          continue;
        }


        const safePath = String(sel.path || '').split('/').map(safeSegment).filter(Boolean).join('/');
        const prefix = `${basePath}/${safeSegment(sel.user_email || sel.user_id)}` + (safePath ? `/${safePath}` : '');

        // Arquivo avulso selecionado individualmente: copia direto, sem varrer filhos
        if (String(sel.folder_id || '').startsWith('file:')) {
          const itemId = String(sel.folder_id).slice(5);
          const item = await graphGet(accessToken,
            `/drives/${driveId}/items/${itemId}?$select=id,name,size,file,eTag`);
          if (item?.file && (item.size || 0) <= MAX_FILE_BYTES) {
            const objectKey = `${prefix}/${safeSegment(item.name)}`;
            const st = await copyDriveFileItem(base44, accessToken, storage, source, secondaryStorage,
              ctx, driveId, item, objectKey, deadline);
            if (st === 'failed' && ctx.errors.length < 5) {
              ctx.errors.push(`Upload falhou (S3 rejeitou): ${objectKey}`);
            }
          }
          continue;
        }

        await walkDriveFolder(base44, accessToken, storage, source, secondaryStorage, ctx, driveId,
          `/drives/${driveId}/items/${sel.folder_id}/children`, prefix, 0, deadline);
      } catch (e) {
        if (ctx.errors.length < 5) ctx.errors.push(`pasta ${sel.path || sel.folder_id}: ${e.message}`);
      }
    }
    // Pastas selecionadas empilham copias na fila: drena em paralelo
    await drainCopyQueue(ctx, deadline);
    return {
      items_count: ctx.items,
      size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
      backup_path: basePath,
      errors: ctx.errors,
      skipped: ctx.skipped,
      pending_notes: ctx.pendingNotes,
      timed_out: !!ctx.timedOut,
      manifest: ctx.manifest,
      unchanged: ctx.unchanged,
      removed: ctx.removed
    };
  }

  const users = await graphGetAll(accessToken,
    `/users?$select=id,displayName,mail,userPrincipalName&$top=100`);
  const limitedUsers = users.slice(0, MAX_USERS);
  // Novos tokens delta capturados nesta execucao (por drive)
  const newDelta = {};

  for (const u of limitedUsers) {
    if (!u.mail && !u.userPrincipalName) continue;
    if ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length >= MAX_ITEMS_PER_SOURCE) break;

    try {
      const driveResp = await graphGet(accessToken, `/users/${u.id}/drive`);
      if (!driveResp?.id) continue;

      const userEmail = safeSegment(u.mail || u.userPrincipalName || u.id);
      const userPrefix = `${basePath}/${userEmail}`;

      // Delta (incremental forever): com token salvo, enumera apenas as
      // mudancas desde a ultima execucao; primeira incremental enumera tudo
      // (delta inicial) e captura o token para as proximas
      let usedDelta = null;
      if (deltaMap) {
        usedDelta = await copyDriveDelta(base44, accessToken, storage, source, secondaryStorage, ctx,
          driveResp.id, deltaMap[driveResp.id] || null, userPrefix, deadline);
      }
      if (usedDelta !== null) {
        if (usedDelta) newDelta[driveResp.id] = usedDelta;
      } else {
        await walkDriveFolder(base44, accessToken, storage, source, secondaryStorage, ctx, driveResp.id,
          `/users/${u.id}/drive/root/children`,
          userPrefix, 0, deadline);
      }
    } catch (e) {
      if (ctx.errors.length < 5) {
        ctx.errors.push(`usuario ${u.userPrincipalName || u.id}: ${e.message}`);
      }
    }
  }

  // Drena a fila de copias com uploads simultaneos
  await drainCopyQueue(ctx, deadline);

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    errors: ctx.errors,
    skipped: ctx.skipped,
    pending_notes: ctx.pendingNotes,
    timed_out: !!ctx.timedOut,
    manifest: ctx.manifest,
    unchanged: ctx.unchanged,
    // Pausa por tempo NAO avanca os tokens: o que ficou na fila precisa
    // reaparecer na retomada (a mesma consulta delta e reexecutada)
    delta_links: ctx.timedOut ? {} : newDelta,
    removed: ctx.removed
  };
}

// Percorre recursivamente os filhos de uma pasta de drive (Graph),
// empilhando arquivos na fila de copias paralelas e descendo em subpastas.
async function walkDriveFolder(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, childrenPath, objectKeyPrefix, depth, deadline) {
  const done = () =>
    ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length) >= MAX_ITEMS_PER_SOURCE;
  if (depth > MAX_DEPTH || done() || ctx.timedOut) return;
  if (deadline && Date.now() > deadline) { ctx.timedOut = true; return; }

  const items = await graphGetAll(accessToken,
    `${childrenPath}?$select=id,name,size,file,folder,eTag&$top=200`);

  // Pasta vazia: grava um marcador de 0 bytes para preservar a estrutura
  if (!ctx.scanOnly && items.length === 0) {
    await uploadWithOptionalEncryption(storage, `${objectKeyPrefix}/`, new Uint8Array(0), source, secondaryStorage).catch(() => {});
  }

  for (const item of items) {
    if (done() || ctx.timedOut) return;
    if (deadline && Date.now() > deadline) { ctx.timedOut = true; return; }

    if (item.folder) {
      try {
        await walkDriveFolder(base44, accessToken, storage, source, secondaryStorage, ctx, driveId,
          `/drives/${driveId}/items/${item.id}/children`,
          `${objectKeyPrefix}/${safeSegment(item.name)}`, depth + 1, deadline);
      } catch (e) {
        if (ctx.errors.length < 5) {
          ctx.errors.push(`subpasta ${item.name}: ${e.message}`);
        }
      }
      continue;
    }

    if (!item.file) continue;

    if (item.size > MAX_FILE_BYTES) {
      if (ctx.skipped.length < 20) {
        ctx.skipped.push(`${objectKeyPrefix}/${item.name} (${Math.round(item.size / (1024 * 1024 * 1024) * 100) / 100} GB)`);
      }
      continue;
    }

    const objectKey = `${objectKeyPrefix}/${safeSegment(item.name)}`;
    // Copias empilhadas na fila: workers drenam em paralelo
    ctx.queue.push(async () => {
      const st = await copyDriveFileItem(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, item, objectKey, deadline);
      if (st === 'failed' && ctx.errors.length < 5) {
        ctx.errors.push(`Upload falhou (S3 rejeitou): ${objectKey}`);
      }
    });
  }
}

// ============================================================
// Backup Exchange Mail (todos os usuarios, todas as pastas)
// ============================================================
async function backupExchangeMail(accessToken, storage, source, secondaryStorage, deadline, baseline, inCtx, progress) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/exchange_mail/${source.tenant_id}/${datePart}`;
  const ctx = inCtx || { items: 0, sizeBytes: 0, skipped: [], pendingNotes: [], timedOut: false, baseline: baseline || {}, manifest: {}, unchanged: 0, progress: progress || null, queue: [] };

  const users = await graphGetAll(accessToken,
    `/users?$select=id,displayName,mail,userPrincipalName&$top=100`);

  // Escopo: se houver caixas selecionadas, faz backup apenas delas
  const selection = Array.isArray(source.mailbox_selection)
    ? source.mailbox_selection.filter(s => s?.user_id)
    : [];
  let limitedUsers = users.slice(0, MAX_USERS);
  if (selection.length > 0) {
    const selIds = new Set(selection.map(s => s.user_id));
    limitedUsers = users.filter(u => selIds.has(u.id)).slice(0, MAX_USERS);
  }

  for (const u of limitedUsers) {
    if (!u.mail && !u.userPrincipalName) continue;
    if ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length >= MAX_ITEMS_PER_SOURCE || ctx.timedOut) break;

    try {
      const userEmail = safeSegment(u.mail || u.userPrincipalName || u.id);
      await walkMailFolder(accessToken, storage, source, secondaryStorage, ctx,
        u.id, 'root', `${basePath}/${userEmail}`, 0, deadline);
    } catch (e) {
      // skip individual user errors
    }
  }

  // Mensagens .eml empilhadas na fila: downloads/uploads simultaneos
  await drainCopyQueue(ctx, deadline);

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    skipped: ctx.skipped,
    pending_notes: ctx.pendingNotes || [],
    timed_out: !!ctx.timedOut,
    manifest: ctx.manifest,
    unchanged: ctx.unchanged
  };
}

// Percorre recursivamente as pastas de e-mail de um usuario,
// empilhando cada mensagem como .eml comprimido na fila paralela
async function walkMailFolder(accessToken, storage, source, secondaryStorage, ctx, userId, folderId, objectKeyPrefix, depth, deadline) {
  const done = () =>
    ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length) >= MAX_ITEMS_PER_SOURCE;
  if (depth > MAX_DEPTH || done()) return;
  // pausa antes do limite de tempo da funcao: o status e atualizado com
  // pendencia em vez de ficar travado em "running" quando a plataforma
  // mata a execucao
  if (deadline && Date.now() > deadline) { ctx.timedOut = true; return; }

  const folderPath = folderId === 'root'
    ? `/users/${userId}/mailFolders?$select=id,displayName,childFolderCount`
    : `/users/${userId}/mailFolders/${folderId}/childFolders?$select=id,displayName,childFolderCount`;

  let folderName = 'root';
  let messages = [];
  if (folderId !== 'root') {
    try {
      const folder = await graphGet(accessToken, `/users/${userId}/mailFolders/${folderId}?$select=displayName`);
      folderName = folder?.displayName || folderId;
    } catch (e) { /* keep fallback name */ }
  }

  try {
    messages = await graphGetAll(accessToken,
      `/users/${userId}/mailFolders/${folderId}/messages?$top=100&$select=id,subject,receivedDateTime`);
  } catch (e) {
    messages = [];
  }

  for (const msg of messages) {
    if (done() || ctx.timedOut) return;
    // checa o relogio a cada mensagem: uma pasta grande pode consumir
    // minutos so no proprio loop, estourando o limite da funcao
    if (deadline && Date.now() > deadline) { ctx.timedOut = true; return; }
    // Pula mensagens identicas ja copiadas em execucoes anteriores
    const mKey = `${userId}/${msg.id}`;
    const base = (ctx.baseline || {})[mKey];
    if (base && base.etag && msg.receivedDateTime && base.etag === msg.receivedDateTime) {
      ctx.manifest[mKey] = base;
      ctx.unchanged++;
      continue;
    }
    // Modo scan (pre-backup): conta a mensagem no total sem baixa-la
    if (ctx.scanOnly) { ctx.totalItems++; continue; }
    // Copia na fila paralela: download Graph + gzip + upload S3
    ctx.queue.push(async () => {
      try {
        const mimeResp = await fetch(`https://graph.microsoft.com/v1.0/users/${userId}/messages/${msg.id}/$value`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (!mimeResp.ok) return;

        const mimeData = await mimeResp.arrayBuffer();
        const safeSubject = safeSegment(msg.subject || 'sem_assunto');
        if (mimeData.byteLength > MAX_FILE_BYTES) {
          if (ctx.skipped.length < 20) {
            ctx.skipped.push(`${objectKeyPrefix}/${safeSubject} (${Math.round(mimeData.byteLength / (1024 * 1024))} MB)`);
          }
          return;
        }

        const fileName = `${safeSubject}_${String(msg.id).slice(-8)}.eml`;
        const objectKey = `${objectKeyPrefix}/${safeSegment(folderName)}/${fileName}`;
        // .eml e texto puro: gzip antes do S3 corta ~70% do trafego; a
        // descompressao acontece na leitura (verificacao/scan ransomware)
        const compressed = await gzipCompress(mimeData);
        const uploaded = await uploadWithOptionalEncryption(storage, objectKey + '.gz', compressed, source, secondaryStorage);
        if (uploaded) {
          ctx.items++;
          ctx.sizeBytes += mimeData.byteLength;
          ctx.manifest[mKey] = { etag: msg.receivedDateTime || '', size: mimeData.byteLength, key: objectKey + '.gz' };
          await maybeUpdateProgress(ctx);
        }
      } catch (e) {
        // skip individual message errors
      }
    });
  }

  // Descende nas subpastas
  try {
    const childFolders = await graphGetAll(accessToken, folderPath);
    for (const child of childFolders) {
      if (done() || ctx.timedOut) return;
      try {
        await walkMailFolder(accessToken, storage, source, secondaryStorage, ctx,
          userId, child.id, `${objectKeyPrefix}/${safeSegment(child.displayName || child.id)}`, depth + 1, deadline);
      } catch (e) {
        // skip subfolder errors
      }
    }
  } catch (e) {
    // skip folder listing errors
  }
}

// ============================================================
// Backup SharePoint (todos os sites: bibliotecas de documentos)
// ============================================================
async function backupSharePoint(base44, accessToken, storage, source, secondaryStorage, deadline, baseline, inCtx, progress, deltaMap) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/sharepoint/${source.tenant_id}/${datePart}`;
  const ctx = inCtx || { items: 0, sizeBytes: 0, skipped: [], pendingNotes: [], timedOut: false, baseline: baseline || {}, manifest: {}, unchanged: 0, progress: progress || null, queue: [], removed: [] };

  const sites = await graphGetAll(accessToken,
    `/sites?$select=id,displayName,webUrl&$top=100`);
  const newDelta = {};

  for (const site of sites) {
    if ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length >= MAX_ITEMS_PER_SOURCE) break;
    try {
      const drives = await graphGetAll(accessToken,
        `/sites/${site.id}/drives?$select=id,name,driveType`);

      for (const drive of drives) {
        if ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length >= MAX_ITEMS_PER_SOURCE) break;
        try {
          const drivePrefix = `${basePath}/${safeSegment(site.displayName || site.id)}/${safeSegment(drive.name || drive.id)}`;
          // Delta (incremental forever): mudancas desde o ultimo token
          let usedDelta = null;
          if (deltaMap) {
            usedDelta = await copyDriveDelta(base44, accessToken, storage, source, secondaryStorage, ctx,
              drive.id, deltaMap[drive.id] || null, drivePrefix, deadline);
          }
          if (usedDelta !== null) {
            if (usedDelta) newDelta[drive.id] = usedDelta;
          } else {
            await walkDriveFolder(base44, accessToken, storage, source, secondaryStorage, ctx, drive.id,
              `/drives/${drive.id}/root/children`,
              drivePrefix, 0, deadline);
          }
        } catch (e) {
          // skip drive errors
        }
      }
    } catch (e) {
      // skip site errors
    }
  }

  // Drena a fila de copias com uploads simultaneos
  await drainCopyQueue(ctx, deadline);

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    errors: ctx.errors || [],
    skipped: ctx.skipped,
    pending_notes: ctx.pendingNotes || [],
    timed_out: !!ctx.timedOut,
    manifest: ctx.manifest,
    unchanged: ctx.unchanged,
    delta_links: ctx.timedOut ? {} : newDelta,
    removed: ctx.removed
  };
}

// ============================================================
// Backup Teams (mensagens dos canais de cada equipe)
// ============================================================
async function backupTeams(accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/teams/${source.tenant_id}/${datePart}`;
  const ctx = { items: 0, sizeBytes: 0, skipped: [], pendingNotes: [], timedOut: false };

  const teams = await graphGetAll(accessToken,
    `/teams?$select=id,displayName&$top=100`);

  for (const team of teams) {
    if ((ctx.scanOnly ? ctx.totalItems : ctx.items) >= MAX_ITEMS_PER_SOURCE) break;
    try {
      const channels = await graphGetAll(accessToken,
        `/teams/${team.id}/channels?$select=id,displayName&$top=100`);

      for (const channel of channels) {
        if ((ctx.scanOnly ? ctx.totalItems : ctx.items) >= MAX_ITEMS_PER_SOURCE) break;
        try {
          const messages = await graphGetAll(accessToken,
            `/teams/${team.id}/channels/${channel.id}/messages?$top=50&$select=id,createdDateTime,from,body`);

          if (messages.length === 0) continue;

          const channelData = {
            team: team.displayName || team.id,
            channel: channel.displayName || channel.id,
            exported_at: new Date().toISOString(),
            messages: messages.map(m => ({
              id: m.id,
              created_at: m.createdDateTime,
              author: m.from?.user?.displayName || m.from?.application?.displayName || 'desconhecido',
              author_email: m.from?.user?.email || '',
              body: m.body?.content || '',
            })),
          };

          const jsonBytes = new TextEncoder().encode(JSON.stringify(channelData, null, 2)).buffer;
          const objectKey = `${basePath}/${safeSegment(team.displayName || team.id)}/${safeSegment(channel.displayName || channel.id)}.json`;

          // JSON e texto puro: gzip antes do S3 corta ~70% do trafego
          const compressed = await gzipCompress(jsonBytes);
          const uploaded = await uploadWithOptionalEncryption(storage, objectKey + '.gz', compressed, source, secondaryStorage);
          if (uploaded) {
            ctx.items++;
            ctx.sizeBytes += jsonBytes.byteLength;
          }
        } catch (e) {
          // skip channel errors
        }
      }
    } catch (e) {
      // skip team errors
    }
  }

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    skipped: ctx.skipped,
    pending_notes: ctx.pendingNotes || [],
    timed_out: !!ctx.timedOut
  };
}