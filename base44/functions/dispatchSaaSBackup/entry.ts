import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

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
        error: 'M365_CLIENT_ID e M365_CLIENT_SECRET nao configurados. Registre o app Azure AD e configure os secrets antes de executar backups SaaS.'
      }, { status: 200 });
    }

    const filter = manualSourceId
      ? { id: manualSourceId, status: 'connected' }
      : { status: 'connected' };
    const sources = await base44.asServiceRole.entities.SaaSSource.filter(filter, '-created_date', 50);

    const results = [];

    for (const source of sources) {
      try {
        if (!source.tenant_id) {
          throw new Error('Tenant ID nao configurado para esta fonte SaaS');
        }

        const storage = await base44.asServiceRole.entities.StorageConnection
          .get(source.destination_storage_id).catch(() => null);
        if (!storage) {
          throw new Error('Storage de destino nao encontrado');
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
        const history = await base44.asServiceRole.entities.BackupHistory.create({
          backup_job_id: source.id,
          client_id: source.client_id,
          storage_connection_id: source.destination_storage_id,
          run_type: 'full',
          status: 'running',
          started_at: now.toISOString(),
        });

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
            throw new Error('Backup SharePoint sera implementado na proxima fase');
          case 'teams':
            throw new Error('Backup Teams sera implementado na proxima fase');
          default:
            throw new Error(`Provider ${source.provider} nao suportado`);
        }

        const completedAt = new Date();
        const durationMs = completedAt.getTime() - now.getTime();

        await base44.asServiceRole.entities.BackupHistory.update(history.id, {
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
// Graph API helper
// ============================================================
async function graphGet(accessToken, path) {
  const resp = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Graph API ${resp.status}: ${errText}`);
  }
  const text = await resp.text();
  return text ? JSON.parse(text) : null;
}

// ============================================================
// Backup OneDrive (todos os usuarios do tenant)
// ============================================================
async function backupOneDrive(accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/onedrive/${source.tenant_id}/${datePart}`;
  let itemsCount = 0;
  let totalSizeBytes = 0;

  const usersResp = await graphGet(accessToken, '/users?$select=id,displayName,mail,userPrincipalName&$top=50');
  const users = usersResp?.value || [];

  for (const u of users) {
    if (!u.mail && !u.userPrincipalName) continue;

    try {
      const driveResp = await graphGet(accessToken, `/users/${u.id}/drive`);
      if (!driveResp?.id) continue;

      const itemsResp = await graphGet(accessToken, `/users/${u.id}/drive/root/children?$top=100&$select=id,name,size,file,folder`);
      const items = itemsResp?.value || [];

      for (const item of items) {
        if (!item.file) continue;
        if (item.size > 25 * 1024 * 1024) continue;

        try {
          const fileResp = await fetch(`https://graph.microsoft.com/v1.0/users/${u.id}/drive/items/${item.id}/content`, {
            headers: { 'Authorization': `Bearer ${accessToken}` }
          });
          if (!fileResp.ok) continue;

          const fileData = await fileResp.arrayBuffer();
          const userEmail = (u.mail || u.userPrincipalName || u.id).replace(/[^a-zA-Z0-9@._-]/g, '_');
          const objectKey = `${basePath}/${userEmail}/${item.name}`;

          const uploaded = await uploadWithOptionalEncryption(storage, objectKey, fileData, source, secondaryStorage);

          if (uploaded) {
            itemsCount++;
            totalSizeBytes += fileData.byteLength;
          }
        } catch (e) {
          // skip individual file errors
        }
      }
    } catch (e) {
      // skip individual user errors
    }
  }

  return {
    items_count: itemsCount,
    size_mb: Math.round(totalSizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath
  };
}

// ============================================================
// Backup Exchange Mail (todos os usuarios do tenant)
// ============================================================
async function backupExchangeMail(accessToken, storage, source, secondaryStorage) {
  const datePart = new Date().toISOString().slice(0, 10);
  const basePath = `saas/exchange_mail/${source.tenant_id}/${datePart}`;
  let itemsCount = 0;
  let totalSizeBytes = 0;

  const usersResp = await graphGet(accessToken, '/users?$select=id,displayName,mail,userPrincipalName&$top=50');
  const users = usersResp?.value || [];

  for (const u of users) {
    if (!u.mail && !u.userPrincipalName) continue;

    try {
      const msgsResp = await graphGet(accessToken,
        `/users/${u.id}/mailFolders/inbox/messages?$top=50&$select=id,subject,receivedDateTime`);
      const messages = msgsResp?.value || [];

      for (const msg of messages) {
        try {
          const mimeResp = await fetch(`https://graph.microsoft.com/v1.0/users/${u.id}/messages/${msg.id}/$value`, {
            headers: { 'Authorization': `Bearer ${accessToken}` }
          });
          if (!mimeResp.ok) continue;

          const mimeData = await mimeResp.arrayBuffer();
          const userEmail = (u.mail || u.userPrincipalName || u.id).replace(/[^a-zA-Z0-9@._-]/g, '_');
          const safeSubject = (msg.subject || 'sem_assunto').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
          const fileName = `${safeSubject}_${msg.id.slice(-8)}.eml`;
          const objectKey = `${basePath}/${userEmail}/${fileName}`;

          const uploaded = await uploadWithOptionalEncryption(storage, objectKey, mimeData, source);

          if (uploaded) {
            itemsCount++;
            totalSizeBytes += mimeData.byteLength;
          }
        } catch (e) {
          // skip individual message errors
        }
      }
    } catch (e) {
      // skip individual user errors
    }
  }

  return {
    items_count: itemsCount,
    size_mb: Math.round(totalSizeBytes / (1024 * 1024) * 100) / 100,
    backup_path: basePath
  };
}

// ============================================================
// S3 Upload (AWS Signature V4)
// ============================================================
async function s3Upload(endpoint, region, bucket, accessKey, secretKey, objectKey, fileData) {
  const service = 's3';
  const regionVal = region || 'us-east-1';
  const epHost = (endpoint || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!epHost || !bucket) throw new Error('Endpoint e bucket sao obrigatorios para S3');

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const payloadHash = await sha256Hex(fileData);
  const canonicalUri = `/${bucket}/${objectKey}`;
  const canonicalHeaders = `host:${epHost}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = `PUT\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;

  const crHash = await sha256Hex(canonicalRequest);
  const scope = `${dateStamp}/${regionVal}/${service}/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${crHash}`;

  const encoder = new TextEncoder();
  const kDate = await hmacSha256(encoder.encode('AWS4' + secretKey), dateStamp);
  const kRegion = await hmacSha256(kDate, regionVal);
  const kService = await hmacSha256(kRegion, service);
  const kSigning = await hmacSha256(kService, 'aws4_request');
  const signature = bufToHex(await hmacSha256(kSigning, stringToSign));

  const authHeader = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const uploadUrl = `https://${epHost}/${bucket}/${objectKey}`;

  const resp = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Authorization': authHeader,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      'Content-Type': 'application/octet-stream'
    },
    body: fileData
  });

  return resp.status >= 200 && resp.status < 300;
}

async function sha256Hex(data) {
  const buf = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return bufToHex(hash);
}

async function hmacSha256(key, data) {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
}

function bufToHex(buf) {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ============================================================
// Criptografia AES-256-CBC (mesmo padrao do agente Windows)
// IV (16 bytes) + ciphertext, chave derivada via SHA-256 da senha
// ============================================================
async function encryptData(plaintext, password) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(password));
  const iv = crypto.getRandomValues(new Uint8Array(16));
  const cryptoKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-CBC' }, false, ['encrypt']);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, cryptoKey, plaintext);
  const result = new Uint8Array(iv.length + ciphertext.byteLength);
  result.set(iv, 0);
  result.set(new Uint8Array(ciphertext), iv.length);
  return result.buffer;
}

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