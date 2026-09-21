import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { s3Upload, encryptData } from "../../shared/s3Crypto.ts";

// Limites operacionais — evita estourar tempo/memória da função em tenants grandes
const MAX_FILE_BYTES = 25 * 1024 * 1024; // arquivos individuais acima disso são pulados
const MAX_USERS = 200;                    // usuários por tenant
const MAX_PAGES = 50;                     // páginas de paginação Graph por recurso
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

        if (backupResult.items_count === 0 && backupResult.errors?.length) {
          throw new Error(`Backup gravou 0 itens. Erros: ${backupResult.errors.join(' | ')}`);
        }

        const completedAt = new Date();
        const durationMs = completedAt.getTime() - now.getTime();

        await base44.asServiceRole.entities.BackupHistory.update(history?.id, {
          status: 'success',
          completed_at: completedAt.toISOString(),
          duration_ms: durationMs,
          files_backed_up: backupResult.items_count,
          size_mb: backupResult.size_mb,
          backup_file_path: backupResult.backup_path,
        });

        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_backup_status: 'success',
          items_backed_up: backupResult.items_count,
          storage_used_mb: backupResult.size_mb,
          last_error: ''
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
          size_mb: backupResult.size_mb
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

// ============================================================
// M365 Token (Client Credentials Flow)
// ============================================================
async function getM365Token(tenantId, clientId, clientSecret) {
  const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials'
  });

  const resp = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params
  });

  const data = await resp.json();
  if (!data.access_token) {
    throw new Error(`Falha ao obter token M365: ${data.error_description || data.error || 'erro desconhecido'}`);
  }
  return data.access_token;
}

// ============================================================
// Graph API helpers (com paginação)
// ============================================================
async function graphFetch(accessToken, url) {
  const resp = await fetch(url, {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Graph API ${resp.status}: ${errText.slice(0, 200)}`);
  }
  const text = await resp.text();
  return text ? JSON.parse(text) : null;
}

async function graphGet(accessToken, path) {
  return graphFetch(accessToken, `https://graph.microsoft.com/v1.0${path}`);
}

// Percorre todas as páginas (@odata.nextLink) de uma coleção Graph
async function graphGetAll(accessToken, path) {
  const items = [];
  let url = `https://graph.microsoft.com/v1.0${path}`;
  let pages = 0;
  while (url && pages < MAX_PAGES) {
    const resp = await graphFetch(accessToken, url);
    const value = resp?.value || [];
    items.push(...value);
    url = resp?.['@odata.nextLink'] || null;
    pages++;
    if (items.length >= MAX_ITEMS_PER_SOURCE) break;
  }
  return items;
}

function safeSegment(segment) {
  return String(segment || '').replace(/[^a-zA-Z0-9@._\-\u00C0-\u017F ]/g, '_').trim().slice(0, 120) || 'sem_nome';
}

// ============================================================
// Upload com criptografia opcional + replicação DR
// ============================================================
async function uploadWithOptionalEncryption(storage, objectKey, fileData, source, secondaryStorage) {
  let dataToUpload = fileData;
  let finalObjectKey = objectKey;

  if (source.encryption_enabled && source.encryption_password) {
    dataToUpload = await encryptData(fileData, source.encryption_password);
    finalObjectKey = objectKey + '.enc';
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
// Backup OneDrive (todos os usuarios do tenant, com subpastas)
// ============================================================
async function backupOneDrive(accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/onedrive/${source.tenant_id}/${datePart}`;
  const ctx = { items: 0, sizeBytes: 0, errors: [] };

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
    errors: ctx.errors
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
    if (item.size > MAX_FILE_BYTES) continue;

    let objectKey = '';
    try {
      const fileResp = await fetch(`https://graph.microsoft.com/v1.0/drives/${driveId}/items/${item.id}/content`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      if (!fileResp.ok) continue;

      const fileData = await fileResp.arrayBuffer();
      objectKey = `${objectKeyPrefix}/${safeSegment(item.name)}`;

      const uploaded = await uploadWithOptionalEncryption(storage, objectKey, fileData, source, secondaryStorage);
      if (uploaded) {
        ctx.items++;
        ctx.sizeBytes += fileData.byteLength;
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
  const ctx = { items: 0, sizeBytes: 0 };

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
    backup_path: basePath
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
      if (mimeData.byteLength > MAX_FILE_BYTES) continue;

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
  const ctx = { items: 0, sizeBytes: 0 };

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
    backup_path: basePath
  };
}

// ============================================================
// Backup Teams (mensagens dos canais de cada equipe)
// ============================================================
async function backupTeams(accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/teams/${source.tenant_id}/${datePart}`;
  const ctx = { items: 0, sizeBytes: 0 };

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
    backup_path: basePath
  };
}