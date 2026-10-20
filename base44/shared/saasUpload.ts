import { s3Upload, s3Download, encryptData, decryptData, s3UploadEncryptedMultipart, s3MultipartInitiate, s3PartUpload, s3MultipartComplete, s3MultipartAbort, bufToHex, s3ListObjects } from "./s3Crypto.ts";
import { graphDownloadRange } from "./m365Graph.ts";

// Limites operacionais compartilhados entre o despachante e os helpers
export const MAX_FILE_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB — acima disso o arquivo é pulado e REPORTADO como pendência

// Aceleração de cópia: partes multipart simultâneas nos arquivos grandes
// (sem criptografia: a cadeia CBC é sequencial). 2 partes: mais que isso,
// com N arquivos grandes na fila em paralelo, estoura a memória do worker.
export const PARALLEL_PARTS = 2;

// ============================================================
// Manifesto de mudanças (modo incremental/diferencial): JSON salvo
// junto dos backups no próprio bucket, cifrado quando a fonte usa
// criptografia. Registra ETag/tamanho/local de cada item copiado.
// ============================================================
export function manifestDir(source) {
  return `saas/${source.provider}/${source.tenant_id}/_manifests`;
}

async function sha256Hex(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value || '')));
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// Objetos fisicos sao imutaveis e enderecados pela identidade + versao do
// conteudo. A mesma versao reutiliza a mesma chave; uma alteracao ganha outra
// chave. Os manifestos de snapshot fornecem a visao logica completa.
export async function immutableObjectKey(source, logicalKey, itemIdentity, contentVersion) {
  const root = `saas/${source.provider}/${source.tenant_id}`;
  const sourcePart = safeSegment(source.id || 'legacy');
  const itemHash = (await sha256Hex(`${source.id || ''}|${itemIdentity || logicalKey}`)).slice(0, 24);
  const encryptionGeneration = source.encryption_enabled ? (source.encryption_password || '') : 'plain';
  const versionHash = (await sha256Hex(`${itemIdentity || ''}|${contentVersion || ''}|${encryptionGeneration}`)).slice(0, 40);
  const fileName = String(logicalKey || '').split('/').pop() || 'arquivo';
  const suffixMatch = fileName.match(/(\.[a-zA-Z0-9]{1,12}(?:\.gz)?)$/);
  const suffix = suffixMatch ? suffixMatch[1].toLowerCase() : '';
  return `${root}/_objects/${sourcePart}/${itemHash}/${versionHash}${suffix}`;
}

export function snapshotManifestName(source, createdAt, historyId) {
  const epoch = new Date(createdAt || Date.now()).getTime();
  const safeEpoch = Number.isFinite(epoch) ? epoch : Date.now();
  return `snapshots/${safeSegment(source.id || 'legacy')}/${safeEpoch}-${safeSegment(historyId || crypto.randomUUID())}`;
}

function requireReplica(source, secondaryStorage) {
  if (source.dr_replication_enabled && !secondaryStorage) throw new Error('Réplica DR configurada, mas o destino secundário está indisponível');
}
export async function saveManifest(storage, source, secondaryStorage, name, manifest) {
  requireReplica(source, secondaryStorage);
  const enc = !!(source.encryption_enabled && source.encryption_password);
  const key = `${manifestDir(source)}/${name}.json${enc ? '.enc' : ''}`;
  const json = JSON.stringify(manifest);
  const bytes = enc
    ? await encryptData(new TextEncoder().encode(json), source.encryption_password)
    : new TextEncoder().encode(json);
  const ok = await s3Upload(storage.endpoint, storage.region, storage.bucket,
    storage.access_key_id, storage.secret_access_key, key, bytes);
  if (!ok) throw new Error(`Falha ao gravar manifesto ${name} no storage primário`);
  if (secondaryStorage) {
    const secondaryOk = await s3Upload(secondaryStorage.endpoint, secondaryStorage.region, secondaryStorage.bucket,
      secondaryStorage.access_key_id, secondaryStorage.secret_access_key, key, bytes);
    if (!secondaryOk) throw new Error(`Falha ao gravar manifesto ${name} no storage de DR`);
  }
  return true;
}

export async function loadManifest(storage, source, name) {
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

// Sonda de existencia de manifesto SEM baixar/parsear: carregar o
// manifest-lastfull inteiro (dezenas de MB) apenas para saber se ele existe
// derrubava o worker (OOM) no inicio de toda passada de backup.
export async function manifestExists(storage, source, name) {
  const enc = !!(source.encryption_enabled && source.encryption_password);
  const key = `${manifestDir(source)}/${name}.json${enc ? '.enc' : ''}`;
  try {
    const keys = await s3ListObjects(storage.endpoint, storage.region, storage.bucket,
      storage.access_key_id, storage.secret_access_key, key);
    return keys.includes(key);
  } catch (_e) { return false; }
}

export function safeSegment(segment) {
  return String(segment || '').replace(/[^a-zA-Z0-9@._\-\u00C0-\u017F ]/g, '_').trim().slice(0, 120) || 'sem_nome';
}

// ============================================================
// Upload com criptografia opcional + replicação DR
// ============================================================
const MULTIPART_THRESHOLD_BYTES = 16 * 1024 * 1024; // acima disso: multipart cifrado em blocos (limite de memoria)

export async function uploadWithOptionalEncryption(storage, objectKey, fileData, source, secondaryStorage) {
  requireReplica(source, secondaryStorage);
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
    );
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
// 8 MB: acima disso o buffer integral do arquivo (x2 com criptografia, xN com
// uploads paralelos) estourava a memoria do worker — a execucao morria antes
// de salvar o manifesto incremental e a seguinte recopiava tudo
const STREAM_THRESHOLD_BYTES = 8 * 1024 * 1024; // abaixo disso: buffer em memoria (mais rapido); acima: multipart retomavel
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

export async function uploadDriveItem(base44, storage, accessToken, driveId, itemId, fileName, totalBytes, objectKey, source, secondaryStorage, deadline, transferMeta = null) {
  if (totalBytes <= STREAM_THRESHOLD_BYTES) {
    const contentUrl = `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${itemId}/content`;
    const fileResp = await fetch(contentUrl, { headers: { 'Authorization': `Bearer ${accessToken}` } });
    if (!fileResp.ok) throw new Error(`Graph download falhou (${fileResp.status})`);
    const fileData = await fileResp.arrayBuffer();
    return await uploadWithOptionalEncryption(storage, objectKey, fileData, source, secondaryStorage);
  }
  return await uploadLargeFileResumable(base44, storage, accessToken, driveId, itemId, fileName, totalBytes, objectKey, source, secondaryStorage, deadline, null, transferMeta);
}

// Upload multipart retomavel de arquivo grande (Graph -> S3), com a
// cadeia de criptografia AES-256-CBC preservada entre execucoes.
// Sem criptografia as partes sao enviadas em janelas paralelas de 3
// (download Graph + upload S3 simultaneos); com criptografia a cadeia
// CBC exige sequencia e a janela e de 1 parte. O estado e persistido
// a cada janela concluida — worker morto no meio reenvia so a janela.
export async function uploadLargeFileResumable(base44, storage, accessToken, driveId, itemId, fileName, totalBytes, plainObjectKey, source, secondaryStorage, deadline, existingState, transferMeta = null) {
  requireReplica(source, secondaryStorage);
  const runStartedAt = Number(source._run_started_at || Date.parse(transferMeta?.run_started_at || existingState?.run_started_at || '') || Date.now());
  const cancellationRequested = async () => {
    const sourceEntity = base44?.asServiceRole?.entities?.SaaSSource;
    if (!sourceEntity?.get) return false;
    const fresh = await sourceEntity.get(source.id).catch(() => null);
    if (!fresh) return true;
    const requestedAt = new Date(fresh.cancel_requested_at || 0).getTime();
    return fresh.last_backup_status === 'cancelled' && requestedAt >= runStartedAt;
  };
  if (await cancellationRequested()) return { cancelled: true };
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
      try {
        secondaryUploadId = await s3MultipartInitiate(secondaryStorage.endpoint, secondaryStorage.region,
          secondaryStorage.bucket, secondaryStorage.access_key_id, secondaryStorage.secret_access_key, finalKey);
      } catch(error) {
        await s3MultipartAbort(storage.endpoint,storage.region,storage.bucket,storage.access_key_id,storage.secret_access_key,finalKey,uploadId).catch(()=>{});
        throw new Error('Falha ao iniciar réplica DR: '+error.message);
      }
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
      logical_object_key: transferMeta?.logical_object_key || '',
      manifest_key: transferMeta?.manifest_key || '',
      content_etag: transferMeta?.content_etag || '',
      content_mtime: transferMeta?.content_mtime || '',
      total_bytes: totalBytes,
      upload_id: uploadId,
      next_offset: 0,
      part_count: 0,
      etags: [],
      secondary_upload_id: secondaryUploadId,
      secondary_storage_id: secondaryStorage?.id || null,
      primary_completed: false,
      secondary_completed: false,
      secondary_etags: [],
      chain_iv: null,
      encrypted: encrypt,
      fail_count: 0,
      run_started_at: new Date(runStartedAt).toISOString(),
      status: 'pending'
    });
  }

  const etags = Array.isArray(state.etags) ? [...state.etags] : [];
  const secEtags = Array.isArray(state.secondary_etags) ? [...state.secondary_etags] : [];
  const secActive = !!(state.secondary_upload_id && secondaryStorage);
  const resuming = (state.part_count || 0) > 0;
  if (secondaryStorage && !secActive) throw new Error('Transferência sem upload secundário: reenvio necessário para garantir DR');
  if (state.secondary_storage_id && state.secondary_storage_id !== secondaryStorage?.id) throw new Error('Destino DR alterado durante a transferência');
  if (secActive && (secEtags.length !== (state.part_count || 0) || secEtags.some(t=>!t))) throw new Error('Transferência legada com partes DR ausentes: reenvio necessário');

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
      if (state.status === 'cancelled' || await cancellationRequested()) {
        await s3MultipartAbort(storage.endpoint, storage.region, storage.bucket,
          storage.access_key_id, storage.secret_access_key, state.object_key, state.upload_id).catch(() => {});
        if (secActive) {
          await s3MultipartAbort(secondaryStorage.endpoint, secondaryStorage.region, secondaryStorage.bucket,
            secondaryStorage.access_key_id, secondaryStorage.secret_access_key, state.object_key, state.secondary_upload_id).catch(() => {});
        }
        await base44.asServiceRole.entities.SaaSLargeTransfer.update(state.id, {
          status: 'cancelled', last_error: 'Cancelado pelo usuário'
        }).catch(() => {});
        return { cancelled: true };
      }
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
            state.object_key, state.secondary_upload_id, b.idx + 1, partData);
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

    // Não conclui um multipart se o cancelamento chegou na última janela.
    if (await cancellationRequested()) {
      await s3MultipartAbort(storage.endpoint, storage.region, storage.bucket,
        storage.access_key_id, storage.secret_access_key, state.object_key, state.upload_id).catch(() => {});
      if (secActive) await s3MultipartAbort(secondaryStorage.endpoint, secondaryStorage.region, secondaryStorage.bucket,
        secondaryStorage.access_key_id, secondaryStorage.secret_access_key, state.object_key, state.secondary_upload_id).catch(() => {});
      await base44.asServiceRole.entities.SaaSLargeTransfer.update(state.id, { status: 'cancelled', last_error: 'Cancelado pelo usuário' }).catch(() => {});
      return { cancelled: true };
    }

    // Só concluir o primário após confirmação da réplica; preservar checkpoints para retry.
    if (secActive && !state.secondary_completed) {
      if (secEtags.length !== partNumber || !secEtags.every(t=>t)) throw new Error('Réplica DR incompleta');
      await s3MultipartComplete(secondaryStorage.endpoint, secondaryStorage.region,
        secondaryStorage.bucket, secondaryStorage.access_key_id, secondaryStorage.secret_access_key,
        state.object_key, state.secondary_upload_id, secEtags);
      state.secondary_completed = true;
      await base44.asServiceRole.entities.SaaSLargeTransfer.update(state.id,{secondary_completed:true});
    }
    if (!state.primary_completed) {
      await s3MultipartComplete(storage.endpoint, storage.region, storage.bucket,
        storage.access_key_id, storage.secret_access_key, state.object_key, state.upload_id, etags);
      state.primary_completed = true;
      await base44.asServiceRole.entities.SaaSLargeTransfer.update(state.id,{primary_completed:true});
    }
    await base44.asServiceRole.entities.SaaSLargeTransfer.delete(state.id);
    return true;
  } catch (e) {
    const failCount = (state.fail_count || 0) + 1;
    await base44.asServiceRole.entities.SaaSLargeTransfer.update(state.id, { fail_count: failCount, last_error: e.message }).catch(() => {});
    if (failCount >= 5 && !state.primary_completed && !state.secondary_completed) {
      await s3MultipartAbort(storage.endpoint, storage.region, storage.bucket,
        storage.access_key_id, storage.secret_access_key, state.object_key, state.upload_id).catch(() => {});
      if (secActive) {
        await s3MultipartAbort(secondaryStorage.endpoint, secondaryStorage.region,
          secondaryStorage.bucket, secondaryStorage.access_key_id, secondaryStorage.secret_access_key,
          state.object_key, state.secondary_upload_id).catch(() => {});
      }
      await base44.asServiceRole.entities.SaaSLargeTransfer.update(state.id,{status:"failed",last_error:e.message}).catch(() => {});
      throw new Error(`Transferência de ${state.file_name || 'arquivo'} descartada após ${failCount} falhas: ${e.message}`);
    }
    throw e;
  }
}