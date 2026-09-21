import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { s3Upload, encryptData, s3UploadEncryptedMultipart, s3MultipartUploadParts } from "../../shared/s3Crypto.ts";
import { getM365Token, graphFetch, graphGet, graphGetAll, graphDownloadRanges } from "../../shared/m365Graph.ts";

// Limites operacionais — evita estourar tempo/memória da função em tenants grandes
const MAX_FILE_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB — acima disso o arquivo é pulado e REPORTADO como pendência
const MAX_USERS = 200;                    // usuários por tenant
const MAX_DEPTH = 10;                     // profundidade de subpastas
const MAX_ITEMS_PER_SOURCE = 5000;        // total de itens por fonte SaaS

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

    const clientId = Deno.env.get('M365_CLIENT_ID');
    const clientSecret = Deno.env.get('M365_CLIENT_SECRET');

    if (!clientId || !clientSecret) {
      return Response.json({
        success: false,
        error: 'M365_CLIENT_ID e M365_CLIENT_SECRET nao configurados. Registre o app Azure AD, conceda o consentimento admin e configure os secrets antes de executar backups SaaS.'
      }, { status: 200 });
    }

    const filter = manualSourceId
      ? { id: manualSourceId, status: 'connected' }
      : { status: 'connected' };
    const sources = await base44.asServiceRole.entities.SaaSSource.filter(filter, '-created_date', 50);

    const results = [];

    for (const source of sources) {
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
          run_type: 'full',
          status: 'running',
          started_at: now.toISOString(),
        }).catch(() => null);

        const token = await getM365Token(source.tenant_id, clientId, clientSecret);

        let backupResult;
        switch (source.provider) {
          case 'onedrive':
            backupResult = await backupOneDrive(token, storage, source, secondaryStorage);
            break;
          case 'exchange_mail':
            backupResult = await backupExchangeMail(token, storage, source, secondaryStorage);
            break;
          case 'sharepoint':
            backupResult = await backupSharePoint(token, storage, source, secondaryStorage);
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

        const completedAt = new Date();
        const durationMs = completedAt.getTime() - now.getTime();

        const issueMsgs = [
          ...(backupResult.errors || []),
          ...(backupResult.skipped || []).map(s => `Arquivo ignorado: ${s}`),
        ];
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

        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_backup_status: 'success',
          items_backed_up: backupResult.items_count,
          storage_used_mb: backupResult.size_mb,
          last_error: issueSummary.slice(0, 500)
        });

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
      results
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

// Helpers Graph (getM365Token, graphFetch, graphGet, graphGetAll)
// importados de ../../shared/m365Graph.ts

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
// Pequenos (<= 16 MB): baixa inteiro e usa o caminho em buffer.
// Grandes: download em partes (Range) + cifra em blocos + multipart —
// a memoria fica ~1 bloco, independente do tamanho do arquivo (GB).
// ============================================================
const STREAM_THRESHOLD_BYTES = 64 * 1024 * 1024; // abaixo disso: buffer em memoria (mais rapido); acima: streaming
const STREAM_CHUNK_BYTES = 8 * 1024 * 1024; // >= 5 MB (minimo S3 por parte) e multiplo de 16 (AES-CBC)

function concatU8(a, b) {
  const result = new Uint8Array(a.byteLength + b.byteLength);
  result.set(a, 0);
  result.set(b, a.byteLength);
  return result;
}

async function uploadDriveItem(storage, accessToken, contentUrl, totalBytes, objectKey, source, secondaryStorage) {
  if (totalBytes <= STREAM_THRESHOLD_BYTES) {
    const fileResp = await fetch(contentUrl, { headers: { 'Authorization': `Bearer ${accessToken}` } });
    if (!fileResp.ok) throw new Error(`Graph download falhou (${fileResp.status})`);
    const fileData = await fileResp.arrayBuffer();
    return await uploadWithOptionalEncryption(storage, objectKey, fileData, source, secondaryStorage);
  }

  const encrypt = source.encryption_enabled && source.encryption_password;
  const finalObjectKey = encrypt ? objectKey + '.enc' : objectKey;

  async function* parts() {
    if (!encrypt) {
      for await (const c of graphDownloadRanges(accessToken, contentUrl, totalBytes, STREAM_CHUNK_BYTES)) {
        yield c.data;
      }
      return;
    }

    const encoder = new TextEncoder();
    const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(source.encryption_password));
    const cryptoKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-CBC' }, false, ['encrypt']);
    const fileIv = crypto.getRandomValues(new Uint8Array(16));

    let pending = new Uint8Array(0);
    let chainIv = fileIv;
    let partNumber = 0;
    let emitted = 0;

    // Cifra um bloco alinhado a 16 bytes; nos blocos intermediarios o padding
    // do WebCrypto e descartado, mantendo a cadeia CBC identica ao encryptData
    const cipherBlock = async (block, isLast) => {
      partNumber++;
      const len = block.byteLength;
      let ciphertext = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: chainIv }, cryptoKey, block);
      if (!isLast) {
        ciphertext = ciphertext.slice(0, len);
        chainIv = new Uint8Array(ciphertext.slice(len - 16, len));
      }
      emitted += len;
      return partNumber === 1 ? concatU8(fileIv, new Uint8Array(ciphertext)) : ciphertext;
    };

    for await (const chunk of graphDownloadRanges(accessToken, contentUrl, totalBytes, STREAM_CHUNK_BYTES)) {
      pending = concatU8(pending, new Uint8Array(chunk.data));
      // emite apenas blocos cheios enquanto ainda restam bytes a baixar
      while (pending.byteLength >= STREAM_CHUNK_BYTES && totalBytes - emitted - pending.byteLength > 0) {
        const block = pending.slice(0, STREAM_CHUNK_BYTES);
        pending = pending.slice(STREAM_CHUNK_BYTES);
        yield await cipherBlock(block, false);
      }
    }
    yield await cipherBlock(pending, true);
  }

  return await s3MultipartUploadParts(
    storage.endpoint, storage.region, storage.bucket,
    storage.access_key_id, storage.secret_access_key,
    finalObjectKey, parts(), secondaryStorage
  );
}

// ============================================================
// Backup OneDrive (todos os usuarios do tenant, com subpastas)
// ============================================================
async function backupOneDrive(accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/onedrive/${source.tenant_id}/${datePart}`;
  const ctx = { items: 0, sizeBytes: 0, errors: [], skipped: [] };

  // Escopo: se houver pastas selecionadas, faz backup apenas delas
  const selection = Array.isArray(source.folder_selection)
    ? source.folder_selection.filter(s => s?.user_id && s?.folder_id)
    : [];
  if (selection.length > 0) {
    const driveCache = new Map();
    for (const sel of selection) {
      if (ctx.items >= MAX_ITEMS_PER_SOURCE) break;
      try {
        if (!driveCache.has(sel.user_id)) {
          const driveResp = await graphGet(accessToken, `/users/${sel.user_id}/drive`);
          driveCache.set(sel.user_id, driveResp?.id || null);
        }
        const driveId = driveCache.get(sel.user_id);
        if (!driveId) {
          if (ctx.errors.length < 5) ctx.errors.push(`pasta ${sel.path || sel.folder_id}: drive do usuario ${sel.user_email || sel.user_id} inacessivel`);
          continue;
        }


        const safePath = String(sel.path || '').split('/').map(safeSegment).filter(Boolean).join('/');
        const prefix = `${basePath}/${safeSegment(sel.user_email || sel.user_id)}` + (safePath ? `/${safePath}` : '');

        await walkDriveFolder(accessToken, storage, source, secondaryStorage, ctx, driveId,
          `/drives/${driveId}/items/${sel.folder_id}/children`, prefix, 0);
      } catch (e) {
        if (ctx.errors.length < 5) ctx.errors.push(`pasta ${sel.path || sel.folder_id}: ${e.message}`);
      }
    }
    return {
      items_count: ctx.items,
      size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
      backup_path: basePath,
      errors: ctx.errors,
      skipped: ctx.skipped
    };
  }

  const users = await graphGetAll(accessToken,
    `/users?$select=id,displayName,mail,userPrincipalName&$top=100`);
  const limitedUsers = users.slice(0, MAX_USERS);

  for (const u of limitedUsers) {
    if (!u.mail && !u.userPrincipalName) continue;
    if (ctx.items >= MAX_ITEMS_PER_SOURCE) break;

    try {
      const driveResp = await graphGet(accessToken, `/users/${u.id}/drive`);
      if (!driveResp?.id) continue;

      const userEmail = safeSegment(u.mail || u.userPrincipalName || u.id);
      await walkDriveFolder(accessToken, storage, source, secondaryStorage, ctx, driveResp.id,
        `/users/${u.id}/drive/root/children`,
        `${basePath}/${userEmail}`, 0);
    } catch (e) {
      if (ctx.errors.length < 5) {
        ctx.errors.push(`usuario ${u.userPrincipalName || u.id}: ${e.message}`);
      }
    }
  }

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    errors: ctx.errors,
    skipped: ctx.skipped
  };
}

// Percorre recursivamente os filhos de uma pasta de drive (Graph),
// baixando arquivos e descendo em subpastas.
async function walkDriveFolder(accessToken, storage, source, secondaryStorage, ctx, driveId, childrenPath, objectKeyPrefix, depth) {
  if (depth > MAX_DEPTH || ctx.items >= MAX_ITEMS_PER_SOURCE) return;

  const items = await graphGetAll(accessToken,
    `${childrenPath}?$select=id,name,size,file,folder&$top=200`);

  for (const item of items) {
    if (ctx.items >= MAX_ITEMS_PER_SOURCE) return;

    if (item.folder) {
      try {
        await walkDriveFolder(accessToken, storage, source, secondaryStorage, ctx, driveId,
          `/drives/${driveId}/items/${item.id}/children`,
          `${objectKeyPrefix}/${safeSegment(item.name)}`, depth + 1);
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

    let objectKey = '';
    try {
      objectKey = `${objectKeyPrefix}/${safeSegment(item.name)}`;
      const contentUrl = `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${item.id}/content`;

      const uploaded = await uploadDriveItem(storage, accessToken, contentUrl, item.size, objectKey, source, secondaryStorage);
      if (uploaded) {
        ctx.items++;
        ctx.sizeBytes += item.size;
      } else if (ctx.errors.length < 5) {
        ctx.errors.push(`Upload falhou (S3 rejeitou): ${objectKey}`);
      }
    } catch (e) {
      if (ctx.errors.length < 5) ctx.errors.push(`${objectKey || 'arquivo'}: ${e.message}`);
    }
  }
}

// ============================================================
// Backup Exchange Mail (todos os usuarios, todas as pastas)
// ============================================================
async function backupExchangeMail(accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/exchange_mail/${source.tenant_id}/${datePart}`;
  const ctx = { items: 0, sizeBytes: 0, skipped: [] };

  const users = await graphGetAll(accessToken,
    `/users?$select=id,displayName,mail,userPrincipalName&$top=100`);
  const limitedUsers = users.slice(0, MAX_USERS);

  for (const u of limitedUsers) {
    if (!u.mail && !u.userPrincipalName) continue;
    if (ctx.items >= MAX_ITEMS_PER_SOURCE) break;

    try {
      const userEmail = safeSegment(u.mail || u.userPrincipalName || u.id);
      await walkMailFolder(accessToken, storage, source, secondaryStorage, ctx,
        u.id, 'root', `${basePath}/${userEmail}`, 0);
    } catch (e) {
      // skip individual user errors
    }
  }

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    skipped: ctx.skipped
  };
}

// Percorre recursivamente as pastas de e-mail de um usuario,
// salvando cada mensagem como .eml
async function walkMailFolder(accessToken, storage, source, secondaryStorage, ctx, userId, folderId, objectKeyPrefix, depth) {
  if (depth > MAX_DEPTH || ctx.items >= MAX_ITEMS_PER_SOURCE) return;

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
    if (ctx.items >= MAX_ITEMS_PER_SOURCE) return;
    try {
      const mimeResp = await fetch(`https://graph.microsoft.com/v1.0/users/${userId}/messages/${msg.id}/$value`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      if (!mimeResp.ok) continue;

      const mimeData = await mimeResp.arrayBuffer();
      if (mimeData.byteLength > MAX_FILE_BYTES) {
        if (ctx.skipped.length < 20) {
          ctx.skipped.push(`${objectKeyPrefix}/${safeSubject} (${Math.round(mimeData.byteLength / (1024 * 1024))} MB)`);
        }
        continue;
      }

      const safeSubject = safeSegment(msg.subject || 'sem_assunto');
      const fileName = `${safeSubject}_${String(msg.id).slice(-8)}.eml`;
      const objectKey = `${objectKeyPrefix}/${safeSegment(folderName)}/${fileName}`;

      const uploaded = await uploadWithOptionalEncryption(storage, objectKey, mimeData, source, secondaryStorage);
      if (uploaded) {
        ctx.items++;
        ctx.sizeBytes += mimeData.byteLength;
      }
    } catch (e) {
      // skip individual message errors
    }
  }

  // Descende nas subpastas
  try {
    const childFolders = await graphGetAll(accessToken, folderPath);
    for (const child of childFolders) {
      if (ctx.items >= MAX_ITEMS_PER_SOURCE) return;
      try {
        await walkMailFolder(accessToken, storage, source, secondaryStorage, ctx,
          userId, child.id, `${objectKeyPrefix}/${safeSegment(child.displayName || child.id)}`, depth + 1);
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
async function backupSharePoint(accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/sharepoint/${source.tenant_id}/${datePart}`;
  const ctx = { items: 0, sizeBytes: 0, skipped: [] };

  const sites = await graphGetAll(accessToken,
    `/sites?$select=id,displayName,webUrl&$top=100`);

  for (const site of sites) {
    if (ctx.items >= MAX_ITEMS_PER_SOURCE) break;
    try {
      const drives = await graphGetAll(accessToken,
        `/sites/${site.id}/drives?$select=id,name,driveType`);

      for (const drive of drives) {
        if (ctx.items >= MAX_ITEMS_PER_SOURCE) break;
        try {
          const drivePrefix = `${basePath}/${safeSegment(site.displayName || site.id)}/${safeSegment(drive.name || drive.id)}`;
          await walkDriveFolder(accessToken, storage, source, secondaryStorage, ctx, drive.id,
            `/drives/${drive.id}/root/children`,
            drivePrefix, 0);
        } catch (e) {
          // skip drive errors
        }
      }
    } catch (e) {
      // skip site errors
    }
  }

  return {
    items_count: ctx.items,
    size_mb: Math.round(ctx.sizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath,
    skipped: ctx.skipped
  };
}

// ============================================================
// Backup Teams (mensagens dos canais de cada equipe)
// ============================================================
async function backupTeams(accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/teams/${source.tenant_id}/${datePart}`;
  const ctx = { items: 0, sizeBytes: 0, skipped: [] };

  const teams = await graphGetAll(accessToken,
    `/teams?$select=id,displayName&$top=100`);

  for (const team of teams) {
    if (ctx.items >= MAX_ITEMS_PER_SOURCE) break;
    try {
      const channels = await graphGetAll(accessToken,
        `/teams/${team.id}/channels?$select=id,displayName&$top=100`);

      for (const channel of channels) {
        if (ctx.items >= MAX_ITEMS_PER_SOURCE) break;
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

          const uploaded = await uploadWithOptionalEncryption(storage, objectKey, jsonBytes, source, secondaryStorage);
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
    skipped: ctx.skipped
  };
}