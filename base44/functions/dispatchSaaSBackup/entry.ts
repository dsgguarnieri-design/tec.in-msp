import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { s3Upload, gzipCompress } from "../../shared/s3Crypto.ts";
import { MAX_FILE_BYTES, saveManifest, loadManifest, safeSegment, immutableObjectKey, snapshotManifestName, uploadWithOptionalEncryption, uploadDriveItem, uploadLargeFileResumable, manifestExists } from "../../shared/saasUpload.ts";
import { getM365Token, graphFetch, graphGet, graphGetAll, graphGetBatch, graphDownloadRange, graphGetDelta } from "../../shared/m365Graph.ts";

// Limites operacionais — evita estourar tempo/memória da função em tenants grandes
// (MAX_FILE_BYTES vem de ../../shared/saasUpload.ts)
const MAX_USERS = 200;                    // usuários por tenant
const MAX_DEPTH = 50;                     // profundidade de subpastas (SharePoint permite árvores extensas)
const MAX_ITEMS_PER_SOURCE = 5000;        // total de itens por fonte SaaS
const RUN_BUDGET_MS = 75 * 1000;           // margem antes do teto de CPU/memoria da plataforma: pausa, persiste e a cadeia retoma
const ACTIVE_RUN_WINDOW_MS = 6 * 60 * 1000; // após o limite da plataforma, histórico running é órfão

// Aceleração de cópia: uploads simultâneos (a latência Graph->S3 domina
// o tempo total; paralelismo multiplica a vazão sem multiplicar o custo)
const PARALLEL_UPLOADS = 6;               // arquivos de drive copiados simultaneamente
const MAIL_PARALLEL_UPLOADS = 3;          // Exchange: 3 workers paralelos — mais que isso multiplica os buffers gzip/cripto na RAM e derruba o worker
const MAIL_RETRY_ATTEMPTS = 8;            // respeita Retry-After antes de pausar para retomada
const MAIL_MAX_MESSAGE_BYTES = 100 * 1024 * 1024; // MIME maior que isso estoura a memoria do worker ao carregar em RAM
const OUTLOOK_IMMUTABLE_HEADERS = { 'Prefer': 'IdType="ImmutableId"' };

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Ação de backup restrita a administradores' }, { status: user ? 403 : 401 });
    }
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

    // Modo retomada: continua apenas transferências grandes pendentes.
    // Não inicia uma nova cópia e por isso pode rodar pelo workflow técnico.
    if (body?.resume_only) {
      const resumeResult = await resumePendingTransfers(base44, clientId, clientSecret);
      return Response.json({ success: true, ...resumeResult }, { status: 200 });
    }

    // Toda NOVA execução precisa apontar uma fonte concreta. Isso bloqueia
    // workflows legados ou chamadas vazias de iniciarem backup de todas as
    // fontes sem que exista uma rotina configurada pelo usuário.
    if (!manualSourceId && !body?.continue_paused) {
      return Response.json({
        success: false,
        error: 'Informe a fonte do backup. Execuções em massa sem rotina foram desativadas.'
      }, { status: 200 });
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
      // Guarda de concorrência: depois do limite máximo da função, um histórico
      // ainda em running é órfão e não pode bloquear indefinidamente a retomada.
      const activeHistories = await base44.asServiceRole.entities.BackupHistory
        .filter({ status: 'running' }, '-started_at', 50).catch(() => []);
      const activeSources = new Set((activeHistories || [])
        .filter(h => h.backup_job_id && h.started_at &&
          new Date(h.started_at).getTime() > Date.now() - ACTIVE_RUN_WINDOW_MS)
        .map(h => h.backup_job_id));
      const resumable = [];
      for (const source of runningSources) {
        const withinResumeWindow = source.status === 'connected' && source.tenant_id &&
          (source.last_backup_at || '') >= recencyCutoff;
        if (withinResumeWindow) { resumable.push(source); continue; }
        // Execucao presa: a janela de retomada (24h) expirou sem que a cadeia
        // completasse o volume. Encerra o status para o cartao nao ficar
        // travado em "executando" para sempre; um novo backup incremental
        // continua de onde parou pelo manifesto.
        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_backup_status: 'partial',
          last_error: 'Execução pausada por limite de tempo não foi retomada em 24h. Execute um novo backup para continuar de onde parou.'
        }).catch(() => {});
      }
      sources = resumable.filter(s => !activeSources.has(s.id));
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
      const runStartedAt = Date.now();
      // Marcador somente em memória: um pedido antigo de cancelamento não
      // impede uma nova execução iniciada conscientemente pelo administrador.
      source._run_started_at = runStartedAt;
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

        // Idempotência da execução manual: duplo clique/retry do navegador não
        // pode abrir dois históricos nem publicar dois pontos de restauração.
        const recentRunning = await base44.asServiceRole.entities.BackupHistory
          .filter({ backup_job_id: source.id, status: 'running' }, '-started_at', 10)
          .catch(() => []);
        const activeRun = (recentRunning || []).find(h => h.started_at &&
          new Date(h.started_at).getTime() > Date.now() - ACTIVE_RUN_WINDOW_MS);
        // A plataforma encerra a função em cerca de 5 min. Se ela não conseguiu
        // finalizar o histórico, fecha o registro órfão antes de abrir a retomada.
        const staleRuns = (recentRunning || []).filter(h => h.id && h.started_at &&
          new Date(h.started_at).getTime() <= Date.now() - ACTIVE_RUN_WINDOW_MS);
        await Promise.all(staleRuns.map(h => base44.asServiceRole.entities.BackupHistory.update(h.id, {
          status: 'partial',
          completed_at: new Date().toISOString(),
          error_message: h.error_message || 'Execução interrompida pelo limite da plataforma — retomada automática pendente'
        }).catch(() => {})));
        if (activeRun) {
          results.push({
            source_id: source.id,
            provider: source.provider,
            success: false,
            busy: true,
            error: 'Já existe um backup desta fonte em andamento. Aguarde a conclusão antes de iniciar outro.'
          });
          continue;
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
        let hadManifest = false;
        // Toda execução produz uma visão lógica completa. O manifesto latest é
        // sempre a base de deduplicação, independentemente do rótulo full/
        // incremental/differential; somente conteúdo novo ou alterado é enviado.
        let deltaBaseline = null;
        let mailStateBaseline = null;
        if (isDriveProvider || isExchange) {
          // Baseline COMPACTA de deduplicacao: no inicio de TODA passada o
          // manifesto cheio era parseado duas vezes (latest para dedup +
          // lastfull inteiro so para um booleano) — o pico de RAM derrubava o
          // worker (OOM) logo no comeco da copia. O estado compacto vive no
          // proprio bucket (manifest-dedup); o manifesto cheio so e parseado
          // na finalizacao e na migracao unica abaixo.
          const scope = JSON.stringify((source.folder_selection || []).map(s => [s.user_id, s.folder_id, s.path || '']).sort());
          let dedup = await loadManifest(storage, source, 'manifest-dedup').catch(() => null);
          if (!dedup?.files) {
            const latest = await loadManifest(storage, source, 'manifest-latest').catch(() => null);
            hadManifest = !!latest?.files;
            const compact = {};
            for (const k of Object.keys(latest?.files || {})) {
              const e = latest.files[k];
              compact[k] = { etag: e?.etag || '', size: Number(e?.size || 0) };
            }
            await saveManifest(storage, source, secondaryStorage, 'manifest-dedup', {
              version: 1,
              updated_at: new Date().toISOString(),
              delta_scope: latest?.delta_scope || scope,
              delta: latest?.delta || {},
              mail_state: latest?.mail_state || null,
              files: compact
            }).catch(() => {});
            dedup = { delta: latest?.delta || {}, delta_scope: latest?.delta_scope, mail_state: latest?.mail_state || null, files: compact };
          } else {
            hadManifest = true;
          }
          baseline = dedup?.files || {};
          deltaBaseline = dedup?.delta_scope === scope ? (dedup?.delta || {}) : {};
          mailStateBaseline = isExchange ? (dedup?.mail_state || null) : null;
          hadLastfull = await manifestExists(storage, source, 'manifest-lastfull');
        }
        // Delta do Graph reduz a enumeração, mas o snapshot final continua
        // completo porque herda todas as entradas inalteradas do latest.
        const deltaScope = JSON.stringify((source.folder_selection || []).map(s => [s.user_id, s.folder_id, s.path || '']).sort());
        const driveDeltaMap = isDriveProvider ? (deltaBaseline || {}) : null;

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
          backup_progress: {phase:'analyzing', examined:0, unchanged:0, updated_at:now.toISOString()},
        }).catch(() => null);

        const token = await getM365Token(source.tenant_id, clientId, clientSecret);

        // Enumeracao unica: delta/walk ja identifica alteracoes e alimenta progresso.
        // Nao repetir uma pre-varredura de ate 90 segundos antes da copia.
        // Progresso ao vivo: callback com throttle atualiza o registro running
        const progress = history?.id
          ? {
              lastUpdate: 0,
              lastManifestSave: 0,
              update: (fields) => base44.asServiceRole.entities.BackupHistory
                .update(history.id, fields).catch(() => {}),
              // Persistencia periodica do manifesto incremental: um crash/OOM
              // no meio da execucao nao perde o progresso ja copiado — a
              // proxima execucao pula o que ja foi gravado em vez de recopiar
              saveManifest: (data) => {
                if (driveDeltaMap) { data.delta = { ...driveDeltaMap }; data.delta_scope = deltaScope; }
                // Checkpoint do estado COMPACTO de deduplicacao: parsear e
                // gravar o manifesto cheio (dezenas de MB) a cada 90 s
                // derrubava o worker (OOM) no meio da copia. As entradas
                // completas (com chaves fisicas) so sao reconstruidas na
                // finalizacao, a partir do manifesto atual do bucket.
                const incoming = data.files || {};
                data.files = {};
                const cur = loadManifest(storage, source, 'manifest-dedup').catch(() => null).then(c => {
                  if (c?.files) {
                    data.files = { ...c.files };
                    data.mail_state = data.mail_state || c.mail_state || null;
                    data.delta = { ...(c.delta || {}), ...(data.delta || {}) };
                    data.delta_scope = data.delta_scope || c.delta_scope;
                  } else if (hadManifest) {
                    // Nunca persistir um checkpoint que perderia as entradas
                    // antigas (a baseline em memoria e compacta)
                    throw new Error('dedup indisponível — checkpoint ignorado');
                  }
                  for (const k of Object.keys(incoming)) {
                    const e = incoming[k];
                    data.files[k] = { etag: e?.etag || '', size: Number(e?.size || 0) };
                  }
                  return saveManifest(storage, source, secondaryStorage, 'manifest-dedup', data);
                });
                return cur;
              }
            }
          : null;

        let backupResult;
        switch (source.provider) {
          case 'onedrive':
            backupResult = await backupOneDrive(base44, token, storage, source, secondaryStorage, deadline, baseline, null, progress, driveDeltaMap);
            break;
          case 'exchange_mail':
            backupResult = await backupExchangeMail(base44, token, storage, source, secondaryStorage, deadline, baseline, null, progress, mailStateBaseline);
            break;
          case 'sharepoint':
            backupResult = await backupSharePoint(base44, token, storage, source, secondaryStorage, deadline, baseline, null, progress, driveDeltaMap);
            break;
          case 'teams':
            backupResult = await backupTeams(base44, token, storage, source, secondaryStorage);
            break;
          default:
            throw new Error(`Provider ${source.provider} nao suportado`);
        }

        if (!backupResult.cancelled && backupResult.items_count === 0 && (backupResult.errors?.length || backupResult.skipped?.length)) {
          const detail = [...(backupResult.errors || []), ...(backupResult.skipped || [])].join(' | ');
          throw new Error(`Backup gravou 0 itens. ${detail}`);
        }

        if (progress?.update) await progress.update({backup_progress:{phase:'finalizing', copied:backupResult.items_count || 0, unchanged:backupResult.unchanged || 0, updated_at:new Date().toISOString()}});
        // Salva o manifesto de mudanças no bucket (merge com a base): mesmo em
        // pausa por tempo o progresso fica persistido, para a retomada em
        // cadeia nao reenviar o que ja foi gravado
        const saveManifestNow = isDriveProvider || isExchange;
        let finalManifestData = null;
        if (saveManifestNow) {
          try {
            console.log('[manifest] modo:', mode, '| itens:', backupResult.items_count,
              '| entradas_manifesto:', Object.keys(backupResult.manifest || {}).length,
              '| inalterados:', backupResult.unchanged,
              '| baseline:', Object.keys(baseline || {}).length);
            // Merge com o bucket: preserva entradas gravadas por retomadas
            // concluídas em paralelo durante esta execução
            const current = await loadManifest(storage, source, 'manifest-latest').catch(() => null);
            if (!current?.files && hadManifest) {
              throw new Error('manifesto atual indisponível — salvamento cancelado para não perder entradas antigas');
            }
            // Base do merge e o manifesto atual do bucket (entradas completas):
            // apenas as entradas NOVAS desta execucao vem do resultado. O merge
            // e feito NO PROPRIO objeto parseado (sem copia integral) para o
            // pico de RAM da finalizacao caber em manifestos grandes
            const files = current?.files || {};
            Object.assign(files, backupResult.manifest || {});
            // Itens removidos no tenant (delta): saem do manifesto para a
            // cadeia incremental nao carregar fantasmas para sempre
            (backupResult.removed || []).forEach(k => { delete files[k]; });
            const manifestData = {
              version: 2,
              updated_at: new Date().toISOString(),
              folder: backupResult.backup_path,
              mode,
              files
            };
            // Cursor técnico do Exchange existe apenas enquanto a visão lógica
            // está incompleta. Ao concluir ou cancelar ele é removido do latest.
            if (isExchange && backupResult.timed_out && !backupResult.cancelled && backupResult.mail_state) {
              manifestData.mail_state = backupResult.mail_state;
            }
            // Tokens delta por drive: apenas na cadeia incremental (latest);
            // execucao pausada NAO avanca o token — o que ficou na fila precisa
            // ser enumerado de novo na retomada
            if (driveDeltaMap) {
              manifestData.delta = { ...(driveDeltaMap || {}), ...(backupResult.delta_links || {}) };
              manifestData.delta_scope = deltaScope;
            }
            await saveManifest(storage, source, secondaryStorage, 'manifest-latest', manifestData);
            finalManifestData = manifestData;
            // Estado COMPACTO de deduplicacao para a proxima passada: sem este
            // arquivo ela voltaria a parsear o manifesto cheio (OOM no inicio)
            const dedupFiles = {};
            for (const k of Object.keys(files)) {
              const e = files[k];
              dedupFiles[k] = { etag: e?.etag || '', size: Number(e?.size || 0) };
            }
            await saveManifest(storage, source, secondaryStorage, 'manifest-dedup', {
              version: 1,
              updated_at: new Date().toISOString(),
              delta_scope: deltaScope,
              delta: manifestData.delta || {},
              mail_state: manifestData.mail_state || null,
              files: dedupFiles
            });
            if ((mode === 'full' || !hadLastfull) && !backupResult.timed_out && !backupResult.cancelled) {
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
        // Erros reais ficam em vermelho no painel; arquivos grandes em
        // andamento NAO sao erro — viram status "executando" + barra de
        // progresso no cartao da fonte
        const realErrorMsgs = backupResult.cancelled ? [] : [
          ...(backupResult.errors || []),
          ...(backupResult.skipped || []).map(s => `Arquivo ignorado: ${s}`),
          ...(backupResult.enumeration_complete === false && !backupResult.timed_out
            ? ['Enumeração incompleta: nem todo o conteúdo selecionado foi percorrido']
            : []),
        ];
        let snapshotId = null;
        // Publica o ponto de restauração somente quando a visão lógica terminou
        // sem pendências. Cada manifesto é imutável e pode referenciar os mesmos
        // objetos físicos das demais retenções (deduplicação por conteúdo).
        const snapshotFileCount = Object.keys(finalManifestData?.files || {}).length;
        if (finalManifestData && snapshotFileCount > 0 && backupResult.enumeration_complete !== false &&
            !backupResult.timed_out && !backupResult.cancelled && pendingNotes.length === 0 && realErrorMsgs.length === 0) {
          try {
            const snapshotName = snapshotManifestName(source, completedAt, history?.id);
            snapshotId = snapshotName.split('/').pop();
            await saveManifest(storage, source, secondaryStorage, snapshotName, {
              ...finalManifestData,
              version: 2,
              complete: true,
              immutable: true,
              snapshot_id: snapshotId,
              source_id: source.id,
              history_id: history?.id || null,
              created_at: completedAt.toISOString(),
              logical_size_bytes: Object.values(finalManifestData.files || {}).reduce((sum, f) => sum + Number(f?.size || 0), 0)
            });
            // Catálogo leve: a tela de restore não precisa abrir centenas de
            // manifestos grandes apenas para descobrir quais cópias são válidas.
            const indexName = `snapshot-index/${safeSegment(source.id)}`;
            const currentIndex = await loadManifest(storage, source, indexName).catch(() => null);
            const point = {
              id: snapshotId,
              created_at: completedAt.toISOString(),
              history_id: history?.id || null,
              file_count: snapshotFileCount,
              logical_size_bytes: Object.values(finalManifestData.files || {}).reduce((sum, f) => sum + Number(f?.size || 0), 0),
              complete: true
            };
            const points = [...(Array.isArray(currentIndex?.points) ? currentIndex.points : [])
              .filter(p => p?.id && p.id !== snapshotId), point]
              .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
              .slice(0, 2000);
            await saveManifest(storage, source, secondaryStorage, indexName, {
              version: 1,
              source_id: source.id,
              updated_at: completedAt.toISOString(),
              points
            });
            console.log('[snapshot] publicado:', snapshotId, '| fonte:', source.id, '| arquivos:', snapshotFileCount);
          } catch (snapshotError) {
            realErrorMsgs.push(`snapshot de retenção: ${snapshotError.message}`);
          }
        }
        // Uma fonte baseada em manifesto nunca pode terminar em verde sem um
        // ponto de restauração publicado. Isso cobre biblioteca vazia, falha
        // silenciosa de catálogo e qualquer condição futura não prevista.
        if (saveManifestNow && !snapshotId && !backupResult.timed_out && !backupResult.cancelled &&
            pendingNotes.length === 0 && realErrorMsgs.length === 0) {
          realErrorMsgs.push(snapshotFileCount === 0
            ? 'Nenhum arquivo foi localizado para criar o ponto de restauração'
            : 'O backup foi gravado, mas o ponto de restauração não foi publicado');
        }
        if (!snapshotId) {
          console.log('[snapshot] não publicado | fonte:', source.id,
            '| arquivos:', snapshotFileCount,
            '| incompleta:', backupResult.enumeration_complete === false,
            '| timeout:', !!backupResult.timed_out,
            '| pendências:', pendingNotes.length,
            '| erros:', realErrorMsgs.length);
        }
        const issueMsgs = backupResult.cancelled
          ? ['Cancelado pelo usuário']
          : [
              ...realErrorMsgs,
              ...pendingNotes.map(p => `Arquivo grande em andamento (retomada automática): ${p}`),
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
          status: backupResult.cancelled ? 'cancelled' : hasIssues ? 'partial' : 'success',
          completed_at: completedAt.toISOString(),
          duration_ms: durationMs,
          files_backed_up: backupResult.items_count,
          size_mb: backupResult.size_mb,
          backup_file_path: backupResult.backup_path,
          backup_progress: {phase:backupResult.cancelled ? 'cancelled' : (backupResult.timed_out || pendingNotes.length) ? 'waiting' : hasIssues ? 'partial' : 'completed', copied:backupResult.items_count || 0, unchanged:backupResult.unchanged || 0, updated_at:completedAt.toISOString()},
          error_message: issueSummary.slice(0, 500)
        });

        // Pausa por tempo mantem o status "running": o workflow de continuacao
        // reexecuta esta fonte em cadeia ate completar todo o volume
        const sourceUpdate = {
          last_backup_status: backupResult.cancelled ? 'cancelled' : (backupResult.timed_out || pendingNotes.length > 0) ? 'running' : realErrorMsgs.length > 0 ? 'partial' : 'success',
          last_error: backupResult.cancelled ? '' : errorSummary.slice(0, 500),
          ...(backupResult.cancelled ? { cancel_confirmed_at: completedAt.toISOString() } : {})
        };
        // Contadores CUMULATIVOS: a cadeia incremental copia um lote por
        // execucao (limite de tempo) e sobrescrever faria o cartao mostrar
        // apenas o lote final, escondendo o total ja copiado da caixa
        if (backupResult.items_count > 0) {
          sourceUpdate.items_backed_up = (source.items_backed_up || 0) + backupResult.items_count;
          sourceUpdate.storage_used_mb = Math.round(((source.storage_used_mb || 0) + (backupResult.size_mb || 0)) * 100) / 100;
        }
        await base44.asServiceRole.entities.SaaSSource.update(source.id, sourceUpdate);

        await base44.asServiceRole.entities.AuditLog.create({
          action: backupResult.cancelled ? 'saas_backup_cancelled_confirmed' : hasIssues ? 'saas_backup_partial' : 'saas_backup_success',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Backup SaaS ${backupResult.cancelled ? "cancelado" : hasIssues ? "com pendências" : "concluído"}: ${backupResult.items_count} itens, ${backupResult.size_mb} MB`,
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
          timed_out: !!backupResult.timed_out,
          cancelled: !!backupResult.cancelled,
          issue_summary: issueSummary,
          snapshot_id: snapshotId
        });
      } catch (error) {
        const freshSource = await base44.asServiceRole.entities.SaaSSource.get(source.id).catch(() => null);
        const cancelled = freshSource?.last_backup_status === 'cancelled' &&
          new Date(freshSource.cancel_requested_at || 0).getTime() >= Number(source._run_started_at || 0);
        if (history) {
          await base44.asServiceRole.entities.BackupHistory.update(history.id, {
            status: cancelled ? 'cancelled' : 'failed',
            completed_at: new Date().toISOString(),
            error_message: cancelled ? 'Cancelado pelo usuário' : String(error.message || '').slice(0, 500)
          }).catch(() => {});
        }
        await base44.asServiceRole.entities.SaaSSource.update(source.id, cancelled ? {
          last_backup_status: 'cancelled',
          last_error: '',
          cancel_confirmed_at: new Date().toISOString()
        } : {
          last_backup_status: 'failed',
          last_error: error.message
        }).catch(() => {});
        await base44.asServiceRole.entities.AuditLog.create({
          action: cancelled ? 'saas_backup_cancelled_confirmed' : 'saas_backup_failed',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: cancelled ? 'Backup SaaS cancelado pelo usuário' : `Backup SaaS falhou: ${error.message}`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { error: cancelled ? '' : error.message, provider: source.provider }
        }).catch(() => {});
        results.push({
          source_id: source.id,
          provider: source.provider,
          success: !!cancelled,
          cancelled: !!cancelled,
          error: cancelled ? '' : error.message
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

// Manifesto, uploads cifrados/multipart retomáveis e helpers de cópia:
// extraídos para ../../shared/saasUpload.ts (importados no topo)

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
    if (!source || source.status !== 'connected' || !source.tenant_id || source.last_backup_status === 'cancelled') continue;
    source._run_started_at = Date.now();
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

    // Transferências grandes em paralelo (lotes de 2): antes uma por vez
    // deixava o arquivo maior monopolizar o orçamento de tempo e os demais
    // congelados no mesmo offset, sem nunca avançar entre as execuções
    const BATCH_TRANSFERS = 2;
    for (let i = 0; i < list.length; i += BATCH_TRANSFERS) {
      if (Date.now() > deadline) { timeUp = true; break outer; }
      const batch = list.slice(i, i + BATCH_TRANSFERS);
      const outcomes = await Promise.all(batch.map(async (st) => {
        try {
          return await uploadLargeFileResumable(base44, storage, token, st.drive_id, st.item_id,
            st.file_name, st.total_bytes, st.object_key, source, secondaryStorage, deadline, st);
        } catch (_e) {
          // falha contabilizada no fail_count do estado
          return null;
        }
      }));
      let batchCompleted = 0;
      let batchBytes = 0;
      for (let j = 0; j < outcomes.length; j++) {
        const res = outcomes[j];
        if (res === true) {
          const st = batch[j];
          completed++;
          batchCompleted++;
          batchBytes += st.total_bytes || 0;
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
          // Registro no manifesto incremental: sem esta entrada a próxima
          // execução reenumera o arquivo (sem baseline) e recopia os GBs do
          // zero — o arquivo "concluído" voltava a ser copiado infinitamente
          try {
            const meta = await graphGet(token, `/drives/${st.drive_id}/items/${st.item_id}?$select=id,eTag,size,lastModifiedDateTime`);
            if (meta?.eTag && (meta.size || 0) === (st.total_bytes || 0)) {
              const m = (await loadManifest(storage, source, 'manifest-latest').catch(() => null)) || {};
              const files = { ...(m.files || {}) };
              const manifestKey = st.manifest_key || `${st.drive_id}/${st.item_id}`;
              files[manifestKey] = {
                etag: st.content_etag || meta.eTag,
                size: meta.size,
                key: String(st.object_key || '').replace(/\.enc$/, ''),
                logical_key: st.logical_object_key || String(st.object_key || '').replace(/\.enc$/, ''),
                mtime: st.content_mtime || meta.lastModifiedDateTime || ''
              };
              await saveManifest(storage, source, secondaryStorage, 'manifest-latest', {
                ...m, updated_at: new Date().toISOString(), files
              });
            }
          } catch (_e) { /* manifesto: falha aqui não invalida a transferência */ }
        } else if (res && res.paused) {
          timeUp = true;
        }
      }
      if (batchCompleted > 0) {
        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          items_backed_up: (source.items_backed_up || 0) + batchCompleted,
          storage_used_mb: Math.round(((source.storage_used_mb || 0) + batchBytes / (1024 * 1024)) * 100) / 100,
          // Concluir um arquivo não elimina erros de outros itens da fonte.
          last_backup_status: source.last_error ? 'partial' : 'success',
          last_error: source.last_error || '',
          last_backup_at: new Date().toISOString()
        }).catch(() => {});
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

// Cancelamento cooperativo: consulta a fonte no máximo a cada 10 s. Os loops
// longos encerram entre páginas/arquivos sem publicar snapshot incompleto.
async function checkCancellation(base44, source, ctx) {
  if (ctx.cancelled) return true;
  const now = Date.now();
  if (now - Number(ctx.lastCancelCheckAt || 0) < 10000) return false;
  ctx.lastCancelCheckAt = now;
  const fresh = await base44.asServiceRole.entities.SaaSSource.get(source.id);
  if (!fresh) { ctx.cancelled = true; return true; }
  const requestedAt = new Date(fresh.cancel_requested_at || 0).getTime();
  const runStartedAt = Number(source._run_started_at || ctx.runStartedAt || 0);
  if (fresh.last_backup_status === 'cancelled' && requestedAt >= runStartedAt) {
    ctx.cancelled = true;
    ctx.cancelledAt = fresh.cancel_requested_at;
    return true;
  }
  return false;
}

// Atualiza (com throttle de 15s) o registro de progresso do backup em curso
async function maybeUpdateProgress(ctx) {
  if (!ctx.progress?.update) return;
  const now = Date.now();
  if (now - (ctx.progress.lastUpdate || 0) < 15000) return;
  ctx.progress.lastUpdate = now;
  await ctx.progress.update({
    backup_progress: {phase:ctx.phase || 'analyzing', examined:Math.max(ctx.examined || 0, ctx.discovered || 0), unchanged:ctx.unchanged || 0, copied:ctx.items || 0, pending:ctx.queue?.length || 0, current_file:ctx.currentFile || '', updated_at:new Date().toISOString()},
    files_backed_up: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100
  });
  // Checkpoint do manifesto a cada 60s (merge com a base): sobrevive a
  // crashes e deixa a retomada incremental consistente
  if (ctx.progress.saveManifest && !ctx.scanOnly &&
      Object.keys(ctx.manifest || {}).length > 0 &&
      now - (ctx.progress.lastManifestSave || 0) >= 90000) {
    ctx.progress.lastManifestSave = now;
    console.log('[checkpoint] iniciando merge+gravação do manifesto incremental | entradas novas:', Object.keys(ctx.manifest || {}).length);
    // Somente entradas NOVAS entram no checkpoint: o closure mescla com o
    // manifesto atual do bucket, que ja contem as entradas completas
    const files = { ...(ctx.manifest || {}) };
    (ctx.removed || []).forEach(k => { delete files[k]; });
    await ctx.progress.saveManifest({
      version: 1,
      updated_at: new Date().toISOString(),
      files,
      ...(ctx.mailState ? { mail_state: ctx.mailState } : {})
    }).catch(() => {});
    console.log('[checkpoint] manifesto gravado no bucket');
  }
}

// Reaproveita imediatamente itens inalterados do manifesto. A checagem ocorre
// durante a enumeração (antes da fila) para que milhares de arquivos já
// protegidos não ocupem o limite reservado aos itens novos/alterados.
function reuseUnchangedDriveItem(ctx, driveId, item, objectKey) {
  const mKey = `${driveId}/${item.id}`;
  const itemEtag = item.eTag || item.etag || '';
  const base = (ctx.baseline || {})[mKey];
  if (!base || !base.etag || !itemEtag || base.etag !== itemEtag || base.size !== item.size) return false;
  // Itens inalterados NAO entram em ctx.manifest: a entrada completa segue no
  // manifesto do bucket (merge na finalizacao) — reescrever dezenas de
  // milhares de entradas por execucao duplicava o heap e derrubava o worker
  ctx.unchanged++;
  return true;
}

// Copia um arquivo de drive novo/alterado (respeitando o manifesto
// incremental) e atualiza o contexto da execucao.
// Retorna 'unchanged' | 'uploaded' | 'paused' | 'failed' | 'scanned'.
async function copyDriveFileItem(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, item, objectKey, deadline) {
  if (await checkCancellation(base44, source, ctx)) return 'cancelled';
  const mKey = `${driveId}/${item.id}`;
  const itemEtag = item.eTag || item.etag || '';
  if (reuseUnchangedDriveItem(ctx, driveId, item, objectKey)) return 'unchanged';
  // Modo scan (pre-backup): conta no total sem copiar
  if (ctx.scanOnly) {
    ctx.totalItems++;
    ctx.totalBytes += item.size || 0;
    return 'scanned';
  }
  ctx.phase = 'copying'; ctx.currentFile = objectKey;
  await maybeUpdateProgress(ctx);
  const physicalKey = await immutableObjectKey(source, objectKey, mKey, itemEtag || `${item.size}:${item.lastModifiedDateTime || ''}`);
  const transferMeta = {
    logical_object_key: objectKey,
    manifest_key: mKey,
    content_etag: itemEtag,
    content_mtime: item.lastModifiedDateTime || '',
    run_started_at: source._run_started_at || Date.now()
  };
  const res = await uploadDriveItem(base44, storage, accessToken, driveId, item.id, item.name, item.size, physicalKey, source, secondaryStorage, deadline, transferMeta);
  if (res === true) {
    ctx.items++;
    ctx.sizeBytes += item.size;
    ctx.manifest[mKey] = { etag: itemEtag, size: item.size, key: physicalKey, logical_key: objectKey, mtime: item.lastModifiedDateTime || '' };
    await maybeUpdateProgress(ctx);
    return 'uploaded';
  }
  if (res && res.cancelled) {
    ctx.cancelled = true;
    return 'cancelled';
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
async function drainCopyQueue(base44, source, ctx, deadline, concurrency = PARALLEL_UPLOADS) {
  const worker = async () => {
    while (ctx.queue && ctx.queue.length > 0) {
      if (ctx.timedOut || ctx.cancelled) return;
      if (await checkCancellation(base44, source, ctx)) return;
      if ((ctx.scanOnly ? ctx.totalItems : ctx.items) >= MAX_ITEMS_PER_SOURCE) return;
      if (deadline && Date.now() > deadline) { ctx.timedOut = true; return; }
      ctx.phase = 'copying';
      await maybeUpdateProgress(ctx);
      const task = ctx.queue.shift();
      try {
        await task();
      } catch (e) {
        if (ctx.errors && ctx.errors.length < 5) ctx.errors.push(e.message);
      }
    }
  };
  const n = Math.min(concurrency, Math.max(1, ctx.queue.length));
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
    || `/drives/${driveId}/root/delta?$select=id,name,size,file,folder,eTag,lastModifiedDateTime,parentReference,deleted,lastModifiedDateTime&$top=200`;
  let delta;
  try {
    ctx.phase = 'analyzing'; ctx.currentFile = userPrefix;
    await maybeUpdateProgress(ctx);
    delta = await graphGetDelta(accessToken, startUrl, 500, {}, async (page) => {
      if (await checkCancellation(base44, source, ctx)) throw new Error('DELTA_CANCELLED');
      if (deadline && Date.now() > deadline) { ctx.timedOut = true; throw new Error('DELTA_PAUSED'); }
      ctx.discovered = (ctx.discovered || 0) + page.filter(item => item.file).length;
      await maybeUpdateProgress(ctx);
    });
  } catch (_e) {
    if (ctx.cancelled || ctx.timedOut) { ctx.enumerationComplete = false; return ''; }
    // Transient errors must not trigger a second expensive full traversal.
    if (deltaLink && /410|syncStateNotFound|resyncRequired/.test(String(_e.message))) {
      return copyDriveDelta(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, null, userPrefix, deadline);
    }
    throw _e;
  }

  for (const item of delta.items) {
    if (await checkCancellation(base44, source, ctx)) break;
    if (ctx.timedOut) { ctx.enumerationComplete = false; break; }
    if ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length >= MAX_ITEMS_PER_SOURCE) {
      ctx.limitReached = true;
      ctx.enumerationComplete = false;
      break;
    }
    if (deadline && Date.now() > deadline) {
      ctx.timedOut = true;
      ctx.enumerationComplete = false;
      break;
    }

    const mKey = `${driveId}/${item.id}`;
    // Item excluido no tenant: sai do manifesto incremental
    if (item.deleted) {
      (ctx.removed = ctx.removed || []).push(mKey);
      continue;
    }
    if (!item.file) continue;
    ctx.examined = (ctx.examined || 0) + 1;
    ctx.currentFile = item.name || '';
    await maybeUpdateProgress(ctx);
    if ((item.size || 0) > MAX_FILE_BYTES) {
      if (ctx.skipped && ctx.skipped.length < 20) {
        ctx.skipped.push(`${userPrefix}/${item.name} (${Math.round(item.size / (1024 * 1024 * 1024) * 100) / 100} GB)`);
      }
      continue;
    }

    const relPath = deltaItemRelPath(item);
    const objectKey = `${userPrefix}${relPath ? '/' + relPath : ''}/${safeSegment(item.name)}`;
    if (reuseUnchangedDriveItem(ctx, driveId, item, objectKey)) continue;
    // Somente conteúdo novo/alterado entra na fila paralela. Isso permite que
    // uma retomada atravesse todo o drive sem ficar presa nos primeiros 5.000.
    ctx.queue.push(async () => {
      const st = await copyDriveFileItem(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, item, objectKey, deadline);
      if (st === 'failed' && ctx.errors.length < 5) {
        ctx.errors.push(`Upload falhou (S3 rejeitou): ${objectKey}`);
      }
    });
  }
  // Token delta só avança quando todos os itens retornados foram processados.
  // String vazia sinaliza "não cair para full agora" sem persistir o token.
  if (!delta.deltaLink) ctx.enumerationComplete = false;
  return (ctx.cancelled || ctx.timedOut || ctx.limitReached || !delta.deltaLink) ? '' : delta.deltaLink;
}

// ============================================================
// Backup OneDrive (todos os usuarios do tenant, com subpastas)
// ============================================================
async function backupOneDrive(base44, accessToken, storage, source, secondaryStorage, deadline, baseline, inCtx, progress, deltaMap) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/onedrive/${source.tenant_id}/${datePart}`;
  const ctx = inCtx || { items: 0, sizeBytes: 0, errors: [], skipped: [], pendingNotes: [], timedOut: false, baseline: baseline || {}, manifest: {}, unchanged: 0, progress: progress || null, queue: [], removed: [] };
  ctx.enumerationComplete = ctx.enumerationComplete !== false;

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
          `/drives/${driveId}/root/children?$select=id,name,size,file,folder,eTag,lastModifiedDateTime&$top=200`);
        for (const item of rootItems) {
          if ((ctx.scanOnly ? ctx.totalItems : ctx.items) >= MAX_ITEMS_PER_SOURCE || ctx.timedOut) break;
          if (!item.file) continue;
    ctx.examined = (ctx.examined || 0) + 1;
    ctx.currentFile = item.name || '';
    await maybeUpdateProgress(ctx);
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
        ctx.enumerationComplete = false;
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


        // filter ANTES do safeSegment: caminho vazio ("usuario inteiro") nao
        // pode virar pasta "sem_nome" na raiz da copia
        const safePath = String(sel.path || '').split('/').filter(Boolean).map(safeSegment).join('/');
        const prefix = `${basePath}/${safeSegment(sel.user_email || sel.user_id)}` + (safePath ? `/${safePath}` : '');

        // Arquivo avulso selecionado individualmente: copia direto, sem varrer filhos
        if (String(sel.folder_id || '').startsWith('file:')) {
          const itemId = String(sel.folder_id).slice(5);
          const item = await graphGet(accessToken,
            `/drives/${driveId}/items/${itemId}?$select=id,name,size,file,eTag,lastModifiedDateTime`);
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
        ctx.enumerationComplete = false;
        if (ctx.errors.length < 5) ctx.errors.push(`pasta ${sel.path || sel.folder_id}: ${e.message}`);
      }
    }
    // Pastas selecionadas empilham copias na fila: drena em paralelo
    await drainCopyQueue(base44, source, ctx, deadline);
    if (ctx.limitReached) ctx.timedOut = true;
    return {
      items_count: ctx.items,
      size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
      backup_path: basePath,
      errors: ctx.errors,
      skipped: ctx.skipped,
      pending_notes: ctx.pendingNotes,
      timed_out: !!ctx.timedOut,
      cancelled: !!ctx.cancelled,
      manifest: ctx.manifest,
      unchanged: ctx.unchanged,
      enumeration_complete: ctx.enumerationComplete !== false,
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
      ctx.enumerationComplete = false;
      if (ctx.errors.length < 5) {
        ctx.errors.push(`usuario ${u.userPrincipalName || u.id}: ${e.message}`);
      }
    }
  }

  // Drena a fila de copias com uploads simultaneos
  await drainCopyQueue(base44, source, ctx, deadline);
  if (ctx.limitReached) ctx.timedOut = true;

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    errors: ctx.errors,
    skipped: ctx.skipped,
    pending_notes: ctx.pendingNotes,
    timed_out: !!ctx.timedOut,
    cancelled: !!ctx.cancelled,
    manifest: ctx.manifest,
    unchanged: ctx.unchanged,
    enumeration_complete: ctx.enumerationComplete !== false,
    // Pausa por tempo NAO avanca os tokens: o que ficou na fila precisa
    // reaparecer na retomada (a mesma consulta delta e reexecutada)
    delta_links: ctx.timedOut || ctx.cancelled || ctx.enumerationComplete === false || ctx.errors.length || ctx.skipped?.length || ctx.queue?.length ? {} : newDelta,
    removed: ctx.removed
  };
}

// Percorre recursivamente os filhos de uma pasta de drive (Graph),
// empilhando arquivos na fila de copias paralelas e descendo em subpastas.
async function walkDriveFolder(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, childrenPath, objectKeyPrefix, depth, deadline) {
  const done = () => {
    if (((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length) >= MAX_ITEMS_PER_SOURCE) {
      ctx.limitReached = true;
      ctx.enumerationComplete = false;
      return true;
    }
    return false;
  };
  if (depth > MAX_DEPTH) {
    ctx.enumerationComplete = false;
    if (ctx.errors.length < 5) ctx.errors.push(`Profundidade máxima excedida em ${objectKeyPrefix}`);
    return;
  }
  if (done() || ctx.timedOut || ctx.cancelled) return;
  if (await checkCancellation(base44, source, ctx)) return;
  if (deadline && Date.now() > deadline) {
    ctx.timedOut = true;
    ctx.enumerationComplete = false;
    return;
  }

  ctx.phase = 'analyzing'; ctx.currentFile = objectKeyPrefix;
  await maybeUpdateProgress(ctx);
  const items = await graphGetAll(accessToken,
    `${childrenPath}?$select=id,name,size,file,folder,eTag,lastModifiedDateTime&$top=200`);

  // Pasta vazia: grava um marcador de 0 bytes para preservar a estrutura
  if (!ctx.scanOnly && items.length === 0) {
    await uploadWithOptionalEncryption(storage, `${objectKeyPrefix}/`, new Uint8Array(0), source, secondaryStorage).catch(() => {});
  }

  for (const item of items) {
    if (done() || ctx.timedOut) return;
    if (deadline && Date.now() > deadline) {
      ctx.timedOut = true;
      ctx.enumerationComplete = false;
      return;
    }

    if (item.folder) {
      try {
        await walkDriveFolder(base44, accessToken, storage, source, secondaryStorage, ctx, driveId,
          `/drives/${driveId}/items/${item.id}/children`,
          `${objectKeyPrefix}/${safeSegment(item.name)}`, depth + 1, deadline);
      } catch (e) {
        ctx.enumerationComplete = false;
        if (ctx.errors.length < 5) {
          ctx.errors.push(`subpasta ${item.name}: ${e.message}`);
        }
      }
      continue;
    }

    if (!item.file) continue;
    ctx.examined = (ctx.examined || 0) + 1;
    ctx.currentFile = item.name || '';
    await maybeUpdateProgress(ctx);

    if (item.size > MAX_FILE_BYTES) {
      if (ctx.skipped.length < 20) {
        ctx.skipped.push(`${objectKeyPrefix}/${item.name} (${Math.round(item.size / (1024 * 1024 * 1024) * 100) / 100} GB)`);
      }
      continue;
    }

    const objectKey = `${objectKeyPrefix}/${safeSegment(item.name)}`;
    if (reuseUnchangedDriveItem(ctx, driveId, item, objectKey)) continue;
    // Somente arquivos novos/alterados entram na fila.
    ctx.queue.push(async () => {
      const st = await copyDriveFileItem(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, item, objectKey, deadline);
      if (st === 'failed' && ctx.errors.length < 5) {
        ctx.errors.push(`Upload falhou (S3 rejeitou): ${objectKey}`);
      }
    });
  }
}

// Download MIME com controle cooperativo de throttle. O Retry-After do Graph
// coordena todos os workers da mesma execução, evitando novas rajadas enquanto
// o serviço pediu espera. Se o orçamento terminar, a mensagem fica pendente e
// será retomada automaticamente, sem virar erro definitivo no painel.
async function fetchMailMimeWithRetry(base44, source, accessToken, userId, messageId, ctx, deadline) {
  ctx.phase = 'copying'; ctx.currentFile = messageId;
  await maybeUpdateProgress(ctx);
  const url = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(userId)}/messages/${encodeURIComponent(messageId)}/$value`;
  let lastResponse = null;

  for (let attempt = 0; attempt < MAIL_RETRY_ATTEMPTS; attempt++) {
    if (await checkCancellation(base44, source, ctx)) return null;
    const sharedWait = Math.max(0, Number(ctx.mailThrottleUntil || 0) - Date.now());
    if (sharedWait > 0) {
      if (deadline && Date.now() + sharedWait >= deadline) {
        ctx.timedOut = true;
        return null;
      }
      await new Promise(resolve => setTimeout(resolve, sharedWait));
    }

    lastResponse = await fetch(url, {
      headers: { 'Authorization': `Bearer ${accessToken}`, ...OUTLOOK_IMMUTABLE_HEADERS }
    });
    if (lastResponse.ok) return lastResponse;

    const retryable = lastResponse.status === 429 || lastResponse.status >= 500;
    if (!retryable) return lastResponse;

    const retryAfterRaw = lastResponse.headers.get('Retry-After');
    const retryAfterSeconds = Number(retryAfterRaw);
    const retryAfterDate = retryAfterRaw && !Number.isFinite(retryAfterSeconds)
      ? Date.parse(retryAfterRaw)
      : NaN;
    const serverDelay = Number.isFinite(retryAfterSeconds)
      ? retryAfterSeconds * 1000
      : Number.isFinite(retryAfterDate)
        ? Math.max(0, retryAfterDate - Date.now())
        : 0;
    const exponentialDelay = Math.min(30000, 1000 * (2 ** attempt));
    const delay = Math.max(serverDelay, exponentialDelay) + Math.floor(Math.random() * 500);
    ctx.mailThrottleUntil = Math.max(Number(ctx.mailThrottleUntil || 0), Date.now() + delay);

    if (deadline && Date.now() + delay >= deadline) {
      ctx.timedOut = true;
      return null;
    }
  }

  // 429/5xx persistente é uma pausa retomável, não uma perda definitiva.
  if (lastResponse?.status === 429 || (lastResponse?.status || 0) >= 500) {
    ctx.timedOut = true;
    return null;
  }
  return lastResponse;
}

// ============================================================
// Backup Exchange Mail (todos os usuarios, todas as pastas)
// ============================================================
async function backupExchangeMail(base44, accessToken, storage, source, secondaryStorage, deadline, baseline, inCtx, progress, persistedMailState = null) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/exchange_mail/${source.tenant_id}/${datePart}`;
  const ctx = inCtx || { items: 0, sizeBytes: 0, errors: [], skipped: [], pendingNotes: [], timedOut: false, baseline: baseline || {}, manifest: {}, unchanged: 0, progress: progress || null, queue: [] };
  ctx.seen = ctx.seen || new Set();
  ctx.enumerationComplete = ctx.enumerationComplete !== false;
  ctx.mailStateStarted = !!persistedMailState;
  ctx.mailState = persistedMailState || { cursors: {}, messages_done: {}, completed: {} };
  ctx.mailState.cursors = ctx.mailState.cursors || {};
  ctx.mailState.messages_done = ctx.mailState.messages_done || {};
  ctx.mailState.completed = ctx.mailState.completed || {};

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

      // A Caixa de Entrada costuma ser a maior pasta e antes dependia da ordem
      // retornada por /mailFolders. Em caixas extensas, outras pastas podiam
      // consumir o orçamento primeiro e o snapshot era publicado sem os itens
      // diretos do Inbox. Processamos o well-known folder explicitamente antes
      // da árvore restante; o conjunto visited evita uma segunda passagem.
      const inbox = await graphGet(accessToken,
        `/users/${encodeURIComponent(u.id)}/mailFolders/inbox?$select=id,displayName,parentFolderId,childFolderCount,totalItemCount`,
        OUTLOOK_IMMUTABLE_HEADERS)
        .catch(() => null);
      if (inbox?.id) {
        await walkMailFolder(base44, accessToken, storage, source, secondaryStorage, ctx,
          u.id, inbox.id,
          `${basePath}/${userEmail}/${safeSegment(inbox.displayName || 'Inbox')}`,
          0, deadline);
      }
      if (!ctx.timedOut && !ctx.limitReached) {
        await walkMailFolder(base44, accessToken, storage, source, secondaryStorage, ctx,
          u.id, 'root', `${basePath}/${userEmail}`, 0, deadline);
      }
    } catch (e) {
      ctx.enumerationComplete = false;
      if (ctx.errors && ctx.errors.length < 5) ctx.errors.push(`Caixa não enumerada: ${u.userPrincipalName || u.id} — ${e.message}`);
    }
  }

  // Mensagens .eml usam paralelismo menor que arquivos de drive: o Graph
  // aplica throttle agressivo ao endpoint MIME ($value).
  await drainCopyQueue(base44, source, ctx, deadline, MAIL_PARALLEL_UPLOADS);

  // Limite de itens por execucao atingido: trata como pausa, nao como
  // conclusao — a cadeia continua na proxima execucao e o manifesto
  // (manifest-latest) pula as mensagens ja copiadas
  if (ctx.limitReached) ctx.timedOut = true;
  // Exclusões só são aplicadas quando toda a enumeração terminou sem falhas;
  // isso impede apagar do snapshot mensagens apenas temporariamente inacessíveis.
  // Uma cadeia retomada não possui o conjunto seen completo em uma única
  // invocação. Nesse caso preservamos itens antigos em vez de confundir
  // "não visto neste lote" com exclusão real e apagar conteúdo válido.
  const removed = (!ctx.mailStateStarted && !ctx.scanOnly && !ctx.timedOut && ctx.enumerationComplete)
    ? Object.keys(ctx.baseline || {}).filter(k => !ctx.seen.has(k))
    : [];

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    errors: ctx.errors || [],
    failed_count: ctx.failed || 0,
    skipped: ctx.skipped,
    pending_notes: ctx.pendingNotes || [],
    timed_out: !!ctx.timedOut,
    cancelled: !!ctx.cancelled,
    manifest: ctx.manifest,
    unchanged: ctx.unchanged,
    enumeration_complete: ctx.enumerationComplete !== false,
    mail_state: ctx.mailState,
    removed
  };
}

// Percorre recursivamente as pastas de e-mail de um usuario,
// empilhando cada mensagem como .eml comprimido na fila paralela
async function walkMailFolder(base44, accessToken, storage, source, secondaryStorage, ctx, userId, folderId, objectKeyPrefix, depth, deadline) {
  ctx.visitedMailFolders = ctx.visitedMailFolders || new Set();
  const folderStateKey = `${userId}/${folderId}`;
  if (ctx.mailState?.completed?.[folderStateKey]) return;
  if (folderId !== 'root') {
    if (ctx.visitedMailFolders.has(folderStateKey)) return;
    ctx.visitedMailFolders.add(folderStateKey);
  }

  const done = () => {
    // Limite de itens por execucao: pausa a varredura — NAO e conclusao; as
    // mensagens restantes continuam na proxima execucao via manifesto
    if (((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length) >= MAX_ITEMS_PER_SOURCE) {
      ctx.limitReached = true;
      return true;
    }
    return false;
  };
  if (depth > MAX_DEPTH || done() || ctx.cancelled) return;
  if (await checkCancellation(base44, source, ctx)) return;
  // pausa antes do limite de tempo da funcao: o status e atualizado com
  // pendencia em vez de ficar travado em "running" quando a plataforma
  // mata a execucao
  if (deadline && Date.now() > deadline) { ctx.timedOut = true; return; }

  const encodedUserId = encodeURIComponent(userId);
  const encodedFolderId = encodeURIComponent(folderId);
  const folderPath = folderId === 'root'
    ? `/users/${encodedUserId}/mailFolders?$select=id,displayName,parentFolderId,childFolderCount,totalItemCount`
    : `/users/${encodedUserId}/mailFolders/${encodedFolderId}/childFolders?$select=id,displayName,parentFolderId,childFolderCount,totalItemCount`;

  let messages = [];
  let nextMailCursor = null;
  // "root" é apenas o nó virtual usado para percorrer as pastas. Para uma
  // pasta física, buscamos no máximo 10 páginas por lote e persistimos o
  // nextLink. Assim cada retomada continua da página pendente, sem reler a
  // caixa inteira antes de voltar a copiar.
  if (folderId !== 'root' && !ctx.mailState.messages_done[folderStateKey]) {
    const firstPage = `/users/${encodedUserId}/mailFolders/${encodedFolderId}/messages?$top=100&$select=id,subject,receivedDateTime,parentFolderId,internetMessageId`;
    const batchStart = ctx.mailState.cursors[folderStateKey] || firstPage;
    ctx.mailState.cursors[folderStateKey] = batchStart;
    try {
      const batch = await graphGetBatch(accessToken, batchStart, 10, OUTLOOK_IMMUTABLE_HEADERS);
      messages = batch.items || [];
      nextMailCursor = batch.nextLink || null;
    } catch (e) {
      // Nunca transforme falha de enumeração em pasta vazia: isso removia os
      // e-mails diretos da Caixa de Entrada e ainda permitia concluir a cópia.
      ctx.enumerationComplete = false;
      if (ctx.errors && ctx.errors.length < 5) {
        ctx.errors.push(`Mensagens da pasta ${folderId} não enumeradas: ${e.message}`);
      }
      return;
    }
  }

  const physicalMessages = messages.filter(msg =>
    String(msg.parentFolderId || '') === String(folderId));

  // objectKeyPrefix já contém o caminho completo da pasta atual. Nas versões
  // anteriores o displayName era acrescentado novamente aqui, produzindo
  // caminhos como "Caixa de Entrada/Caixa de Entrada" e duplicando e-mails
  // visualmente no restaurador. Somente a raiz virtual recebe o segmento root.
  const currentFolderPrefix = folderId === 'root'
    ? `${objectKeyPrefix}/root`
    : objectKeyPrefix;

  for (const msg of physicalMessages) {
    ctx.phase = 'analyzing'; ctx.examined = (ctx.examined || 0) + 1;
    ctx.currentFile = msg.subject || msg.id;
    await maybeUpdateProgress(ctx);
    if (done() || ctx.timedOut || ctx.cancelled) return;
    if (await checkCancellation(base44, source, ctx)) return;
    // checa o relogio a cada mensagem: uma pasta grande pode consumir
    // minutos so no proprio loop, estourando o limite da funcao
    if (deadline && Date.now() > deadline) { ctx.timedOut = true; return; }
    // Pula mensagens identicas ja copiadas em execucoes anteriores
    const mKey = `${userId}/${msg.id}`;
    ctx.seen?.add(mKey);
    const safeSubject = safeSegment(msg.subject || 'sem_assunto');
    const fileName = `${safeSubject}_${String(msg.id).slice(-8)}.eml`;
    const logicalKey = `${currentFolderPrefix}/${fileName}.gz`;
    const base = (ctx.baseline || {})[mKey];
    if (base && base.etag && msg.receivedDateTime && base.etag === msg.receivedDateTime) {
      // Mensagem inalterada: a entrada completa (folder_id, internet_message_id)
      // permanece no manifesto do bucket; aqui so conta o dedup
      ctx.unchanged++;
      continue;
    }
    // Modo scan (pre-backup): conta a mensagem no total sem baixa-la
    if (ctx.scanOnly) { ctx.totalItems++; continue; }
    // Copia na fila paralela: download Graph + gzip + upload S3
    ctx.queue.push(async () => {
      try {
        const mimeResp = await fetchMailMimeWithRetry(base44, source, accessToken, userId, msg.id, ctx, deadline);
        // Throttle persistente ou orçamento encerrado: pausa retomável. O item
        // continua ausente do manifesto e será tentado novamente no próximo ciclo.
        if (!mimeResp) return;
        if (!mimeResp.ok) {
          // Erros permanentes (por exemplo 403/404) precisam ficar visíveis.
          ctx.failed = (ctx.failed || 0) + 1;
          if (ctx.errors && ctx.errors.length < 5) {
            ctx.errors.push(`Mensagem não copiada (Graph ${mimeResp.status}): ${msg.subject || String(msg.id).slice(-8)}`);
          }
          return;
        }

        // Mensagem com anexos gigantes derrubava o worker (OOM): o MIME era
        // carregado inteiro (e duplicado) na RAM. Agora o download e canalizado
        // DIRETO no gzip — o original nunca fica inteiro em memoria — e o teto
        // de 100 MB conta os bytes baixados em tempo real: acima disso o
        // download aborta e a mensagem entra na lista de pendencias do painel.
        console.log('[mail] baixando:', (msg.subject || '').slice(0, 40), '| msg:', String(msg.id).slice(-10), '| decl:', mimeResp.headers.get('content-length'));
        const declaredBytes = Number(mimeResp.headers.get('content-length') || 0);
        if (declaredBytes > MAIL_MAX_MESSAGE_BYTES) {
          if (ctx.skipped.length < 20) {
            ctx.skipped.push(`${currentFolderPrefix}/${safeSubject} (${Math.round(declaredBytes / (1024 * 1024))} MB)`);
          }
          return;
        }
        let mimeBytes = 0;
        let compressed;
        {
          const gz = new CompressionStream('gzip');
          const writer = gz.writable.getWriter();
          const reader = mimeResp.body.getReader();
          // Consome a saida do gzip CONCURRENTEMENTE com o download: sem isso
          // o writer bloqueia por contrapressao e o fluxo travaria
          const outputPromise = new Response(gz.readable).arrayBuffer();
          let tooBig = false;
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              mimeBytes += value.byteLength;
              if (mimeBytes > MAIL_MAX_MESSAGE_BYTES) {
                tooBig = true;
                await reader.cancel().catch(() => {});
                break;
              }
              await writer.write(value);
            }
          } catch (_e) {
            ctx.failed = (ctx.failed || 0) + 1;
            if (ctx.errors && ctx.errors.length < 5) {
              ctx.errors.push(`Mensagem não copiada (download): ${msg.subject || String(msg.id).slice(-8)}`);
            }
            await writer.abort().catch(() => {});
            await outputPromise.catch(() => {});
            return;
          }
          if (tooBig) {
            await writer.abort('limite').catch(() => {});
            await outputPromise.catch(() => {});
            if (ctx.skipped.length < 20) {
              ctx.skipped.push(`${currentFolderPrefix}/${safeSubject} (>100 MB)`);
            }
            return;
          }
          await writer.close().catch(() => {});
          compressed = new Uint8Array(await outputPromise);
        }
        console.log('[mail] gzip ok:', String(msg.id).slice(-10), '| bytes:', mimeBytes, '->', compressed.byteLength);

        // .eml comprimido em stream: gzip corta ~70% do trafego; a
        // descompressao acontece na leitura (verificacao/scan ransomware)
        const physicalKey = await immutableObjectKey(source, logicalKey, mKey, msg.receivedDateTime || `${mimeBytes}`);
        const uploaded = await uploadWithOptionalEncryption(storage, physicalKey, compressed, source, secondaryStorage);
        if (uploaded) {
          ctx.items++;
          ctx.sizeBytes += mimeBytes;
          ctx.manifest[mKey] = { etag: msg.receivedDateTime || '', size: mimeBytes, key: physicalKey, logical_key: logicalKey, mtime: msg.receivedDateTime || '', folder_id: folderId, internet_message_id: msg.internetMessageId || '' };
          await maybeUpdateProgress(ctx);
        }
        console.log('[mail] upload ok:', String(msg.id).slice(-10), '| itens:', ctx.items);
      } catch (e) {
        // Falha de copia e PENDENCIA, nao sucesso silencioso
        ctx.failed = (ctx.failed || 0) + 1;
        if (ctx.errors && ctx.errors.length < 5) {
          ctx.errors.push(`Mensagem não copiada: ${msg.subject || String(msg.id).slice(-8)} — ${e.message}`);
        }
      }
    });
  }

  if (folderId !== 'root' && !ctx.mailState.messages_done[folderStateKey]) {
    // Confirma o cursor somente depois que todo o lote foi copiado. Se o
    // orçamento acabar no meio, a mesma página volta e o manifesto pula os
    // itens já persistidos, sem perder os restantes da fila.
    await drainCopyQueue(base44, source, ctx, deadline, MAIL_PARALLEL_UPLOADS);
    if (ctx.queue.length > 0 && (ctx.items >= MAX_ITEMS_PER_SOURCE || ctx.timedOut)) {
      ctx.limitReached = ctx.items >= MAX_ITEMS_PER_SOURCE;
      ctx.timedOut = true;
      return;
    }
    if (ctx.timedOut || ctx.cancelled) return;
    if (nextMailCursor) {
      ctx.mailState.cursors[folderStateKey] = nextMailCursor;
      ctx.visitedMailFolders.delete(folderStateKey);
      await walkMailFolder(base44, accessToken, storage, source, secondaryStorage, ctx,
        userId, folderId, objectKeyPrefix, depth, deadline);
      return;
    }
    delete ctx.mailState.cursors[folderStateKey];
    ctx.mailState.messages_done[folderStateKey] = true;
  }

  // Descende nas subpastas
  try {
    const childFolders = await graphGetAll(accessToken, folderPath, 50, OUTLOOK_IMMUTABLE_HEADERS);
    for (const child of childFolders) {
      if (done() || ctx.timedOut) return;
      try {
        // Pastas de pesquisa são visões virtuais que repetem mensagens das
        // pastas físicas. O backup preserva somente a estrutura real.
        if (String(child?.['@odata.type'] || '').toLowerCase().includes('mailsearchfolder')) continue;
        await walkMailFolder(base44, accessToken, storage, source, secondaryStorage, ctx,
          userId, child.id, `${objectKeyPrefix}/${safeSegment(child.displayName || child.id)}`, depth + 1, deadline);
        if (ctx.timedOut || ctx.cancelled || ctx.limitReached) return;
      } catch (e) {
        ctx.enumerationComplete = false;
        if (ctx.errors && ctx.errors.length < 5) ctx.errors.push(`Subpasta de e-mail não enumerada: ${e.message}`);
        return;
      }
    }
    ctx.mailState.completed[folderStateKey] = true;
    delete ctx.mailState.messages_done[folderStateKey];
    delete ctx.mailState.cursors[folderStateKey];
  } catch (e) {
    ctx.enumerationComplete = false;
    if (ctx.errors && ctx.errors.length < 5) ctx.errors.push(`Pastas de e-mail não enumeradas: ${e.message}`);
  }
}

// ============================================================
// Backup SharePoint (todos os sites: bibliotecas de documentos)
// ============================================================
async function backupSharePoint(base44, accessToken, storage, source, secondaryStorage, deadline, baseline, inCtx, progress, deltaMap) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/sharepoint/${source.tenant_id}/${datePart}`;
  const ctx = inCtx || { items: 0, sizeBytes: 0, errors: [], skipped: [], pendingNotes: [], timedOut: false, baseline: baseline || {}, manifest: {}, unchanged: 0, progress: progress || null, queue: [], removed: [] };
  ctx.errors = ctx.errors || [];
  ctx.enumerationComplete = ctx.enumerationComplete !== false;

  const selectedDelta = {};
  // Escopo granular do SharePoint. Cada seleção usa user_id como ID da
  // biblioteca (drive) e folder_id como raiz, pasta ou arquivo específico.
  // Sem seleção, preservamos o comportamento de copiar todos os sites.
  const selection = Array.isArray(source.folder_selection)
    ? source.folder_selection.filter(s => s?.user_id && s?.folder_id)
    : [];
  if (selection.length > 0) {
    for (const sel of selection) {
      if ((ctx.scanOnly ? ctx.totalItems : ctx.items) + ctx.queue.length >= MAX_ITEMS_PER_SOURCE || ctx.timedOut) break;
      const driveId = sel.user_id;
      const drivePrefix = `${basePath}/${safeSegment(sel.user_email || driveId)}`;
      try {
        if (sel.folder_id === 'root') {
          const token = await copyDriveDelta(base44, accessToken, storage, source, secondaryStorage, ctx,
            driveId, deltaMap?.[driveId] || null, drivePrefix, deadline);
          if (token !== null) {
            if (token) selectedDelta[driveId] = token;
          } else {
          await walkDriveFolder(base44, accessToken, storage, source, secondaryStorage, ctx, driveId,
            `/drives/${driveId}/root/children`, drivePrefix, 0, deadline);
          }
        } else if (String(sel.folder_id).startsWith('file:')) {
          const itemId = String(sel.folder_id).slice(5);
          const item = await graphGet(accessToken,
            `/drives/${driveId}/items/${itemId}?$select=id,name,size,file,eTag,lastModifiedDateTime`);
          if (item?.file) {
            const safePath = String(sel.path || '').split('/').filter(Boolean).map(safeSegment).join('/');
            const objectKey = `${drivePrefix}${safePath ? `/${safePath}` : ''}/${safeSegment(item.name || sel.folder_name || itemId)}`;
            if (reuseUnchangedDriveItem(ctx, driveId, item, objectKey)) continue;
            ctx.queue.push(async () => {
              const status = await copyDriveFileItem(base44, accessToken, storage, source, secondaryStorage, ctx, driveId, item, objectKey, deadline);
              if (status === 'failed' && ctx.errors.length < 5) ctx.errors.push(`Upload falhou: ${objectKey}`);
            });
          }
        } else {
          const safePath = String(sel.path || sel.folder_name || sel.folder_id).split('/').filter(Boolean).map(safeSegment).join('/');
          const prefix = `${drivePrefix}/${safePath}`;
          await walkDriveFolder(base44, accessToken, storage, source, secondaryStorage, ctx, driveId,
            `/drives/${driveId}/items/${sel.folder_id}/children`, prefix, 0, deadline);
        }
      } catch (error) {
        ctx.enumerationComplete = false;
        if (ctx.errors.length < 5) ctx.errors.push(`Escopo SharePoint ${sel.path || sel.folder_id}: ${error.message}`);
      }
    }
    await drainCopyQueue(base44, source, ctx, deadline);
    if (ctx.limitReached) ctx.timedOut = true;
    return {
      items_count: ctx.items,
      size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
      backup_path: basePath,
      errors: ctx.errors,
      skipped: ctx.skipped,
      pending_notes: ctx.pendingNotes || [],
      timed_out: !!ctx.timedOut,
      cancelled: !!ctx.cancelled,
      manifest: ctx.manifest,
      unchanged: ctx.unchanged,
      enumeration_complete: ctx.enumerationComplete !== false,
      delta_links: ctx.timedOut || ctx.cancelled || ctx.enumerationComplete === false || ctx.errors.length || ctx.skipped?.length || ctx.queue?.length ? {} : selectedDelta,
      removed: ctx.removed
    };
  }

  const sites = await graphGetAll(accessToken,
    `/sites?search=*&$select=id,displayName,webUrl&$top=100`);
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
          ctx.enumerationComplete = false;
          if (ctx.errors.length < 5) ctx.errors.push(`Biblioteca SharePoint ${drive.name || drive.id}: ${e.message}`);
        }
      }
    } catch (e) {
      ctx.enumerationComplete = false;
      if (ctx.errors.length < 5) ctx.errors.push(`Site SharePoint ${site.displayName || site.id}: ${e.message}`);
    }
  }

  // Drena a fila de copias com uploads simultaneos
  await drainCopyQueue(base44, source, ctx, deadline);
  if (ctx.limitReached) ctx.timedOut = true;

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    errors: ctx.errors || [],
    skipped: ctx.skipped,
    pending_notes: ctx.pendingNotes || [],
    timed_out: !!ctx.timedOut,
    cancelled: !!ctx.cancelled,
    manifest: ctx.manifest,
    unchanged: ctx.unchanged,
    enumeration_complete: ctx.enumerationComplete !== false,
    delta_links: ctx.timedOut || ctx.cancelled || ctx.enumerationComplete === false || ctx.errors.length || ctx.skipped?.length || ctx.queue?.length ? {} : newDelta,
    removed: ctx.removed
  };
}

// ============================================================
// Backup Teams (mensagens dos canais de cada equipe)
// ============================================================
async function backupTeams(base44, accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/teams/${source.tenant_id}/${datePart}`;
  const ctx = { items: 0, sizeBytes: 0, skipped: [], pendingNotes: [], timedOut: false };

  const teams = await graphGetAll(accessToken,
    `/teams?$select=id,displayName&$top=100`);

  for (const team of teams) {
    if (await checkCancellation(base44, source, ctx)) break;
    if ((ctx.scanOnly ? ctx.totalItems : ctx.items) >= MAX_ITEMS_PER_SOURCE) break;
    try {
      const channels = await graphGetAll(accessToken,
        `/teams/${team.id}/channels?$select=id,displayName&$top=100`);

      for (const channel of channels) {
        if (await checkCancellation(base44, source, ctx)) break;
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
    timed_out: !!ctx.timedOut,
    cancelled: !!ctx.cancelled
  };
}