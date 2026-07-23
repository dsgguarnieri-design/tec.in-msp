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

    const filter = manualSourceId
      ? { id: manualSourceId, last_backup_status: 'success' }
      : { last_backup_status: 'success' };
    const sources = await base44.asServiceRole.entities.SaaSSource.filter(filter, '-created_date', 50);

    const results = [];

    for (const source of sources) {
      try {
        const storage = await base44.asServiceRole.entities.StorageConnection
          .get(source.destination_storage_id).catch(() => null);
        if (!storage) throw new Error('Storage de destino nao encontrado');

        const histories = await base44.asServiceRole.entities.BackupHistory
          .filter({ backup_job_id: source.id, status: 'success' }, '-completed_at', 1);
        if (!histories || histories.length === 0) {
          throw new Error('Nenhum backup concluido encontrado para verificacao');
        }
        const lastBackup = histories[0];
        if (!lastBackup.backup_file_path) throw new Error('Caminho do backup nao disponivel no historico');

        const objectKeys = await s3ListObjects(
          storage.endpoint, storage.region, storage.bucket,
          storage.access_key_id, storage.secret_access_key,
          lastBackup.backup_file_path
        );

        if (objectKeys.length === 0) {
          throw new Error('Nenhum arquivo encontrado no storage para este backup');
        }

        const randomKey = objectKeys[Math.floor(Math.random() * objectKeys.length)];

        const fileData = await s3Download(
          storage.endpoint, storage.region, storage.bucket,
          storage.access_key_id, storage.secret_access_key,
          randomKey
        );

        let verified = false;
        if (randomKey.endsWith('.enc') && source.encryption_enabled && source.encryption_password) {
          try {
            const decrypted = await decryptData(fileData, source.encryption_password);
            verified = decrypted.byteLength > 0;
          } catch (e) {
            throw new Error(`Falha na descriptografia - backup possivelmente corrompido: ${e.message}`);
          }
        } else {
          verified = fileData.byteLength > 0;
        }

        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_verified_at: new Date().toISOString(),
          last_verify_status: verified ? 'success' : 'failed'
        });

        await base44.asServiceRole.entities.AuditLog.create({
          action: 'saas_backup_verified',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Verificacao de integridade SaaS: ${verified ? 'OK' : 'FALHA'} (${randomKey.split('/').pop()})`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { verified, file: randomKey, size_bytes: fileData.byteLength }
        }).catch(() => {});

        results.push({
          source_id: source.id,
          provider: source.provider,
          verified,
          file_checked: randomKey.split('/').pop()
        });
      } catch (error) {
        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_verified_at: new Date().toISOString(),
          last_verify_status: 'failed'
        }).catch(() => {});

        await base44.asServiceRole.entities.AuditLog.create({
          action: 'saas_verify_failed',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Verificacao de integridade SaaS falhou: ${error.message}`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { error: error.message }
        }).catch(() => {});

        results.push({
          source_id: source.id,
          provider: source.provider,
          verified: false,
          error: error.message
        });
      }
    }

    return Response.json({
      success: true,
      verified: results.length,
      results
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

// ============================================================
// S3 ListObjectsV2 (AWS Signature V4 - GET)
// ============================================================
async function s3ListObjects(endpoint, region, bucket, accessKey, secretKey, prefix) {
  const service = 's3';
  const regionVal = region || 'us-east-1';
  const epHost = (endpoint || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!epHost || !bucket) throw new Error('Endpoint e bucket sao obrigatorios');
  // SSRF protection: block private/internal IP addresses
  const ssrfBlocked = /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2[0-9]|3[01])\.)/;
  if (ssrfBlocked.test(epHost) || epHost === 'localhost' || epHost === '0.0.0.0') {
    throw new Error('Endpoint de storage interno bloqueado');
  }

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const emptyHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const encodedPrefix = encodeURIComponent(prefix);
  const canonicalQuery = `list-type=2&max-keys=10&prefix=${encodedPrefix}`;

  const canonicalUri = `/${bucket}`;
  const canonicalHeaders = `host:${epHost}\nx-amz-content-sha256:${emptyHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = `GET\n${canonicalUri}\n${canonicalQuery}\n${canonicalHeaders}\n${signedHeaders}\n${emptyHash}`;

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
  const listUrl = `https://${epHost}/${bucket}?list-type=2&prefix=${encodedPrefix}&max-keys=10`;

  const resp = await fetch(listUrl, {
    method: 'GET',
    headers: {
      'Authorization': authHeader,
      'x-amz-content-sha256': emptyHash,
      'x-amz-date': amzDate
    }
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`S3 ListObjects falhou: ${resp.status}`);
  }

  const xmlText = await resp.text();
  const keys = [];
  const keyRegex = /<Key>([^<]+)<\/Key>/g;
  let match;
  while ((match = keyRegex.exec(xmlText)) !== null) {
    keys.push(match[1]);
  }
  return keys;
}

// ============================================================
// S3 GetObject (AWS Signature V4 - GET)
// ============================================================
async function s3Download(endpoint, region, bucket, accessKey, secretKey, objectKey) {
  const service = 's3';
  const regionVal = region || 'us-east-1';
  const epHost = (endpoint || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!epHost || !bucket) throw new Error('Endpoint e bucket sao obrigatorios');
  // SSRF protection: block private/internal IP addresses
  const ssrfBlocked = /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2[0-9]|3[01])\.)/;
  if (ssrfBlocked.test(epHost) || epHost === 'localhost' || epHost === '0.0.0.0') {
    throw new Error('Endpoint de storage interno bloqueado');
  }

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const emptyHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

  const canonicalUri = `/${bucket}/${objectKey}`;
  const canonicalHeaders = `host:${epHost}\nx-amz-content-sha256:${emptyHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = `GET\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${emptyHash}`;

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
  const downloadUrl = `https://${epHost}/${bucket}/${objectKey}`;

  const resp = await fetch(downloadUrl, {
    method: 'GET',
    headers: {
      'Authorization': authHeader,
      'x-amz-content-sha256': emptyHash,
      'x-amz-date': amzDate
    }
  });

  if (!resp.ok) {
    throw new Error(`S3 Download falhou: ${resp.status}`);
  }

  return await resp.arrayBuffer();
}

// ============================================================
// Descriptografia AES-256-CBC (IV + ciphertext)
// ============================================================
async function decryptData(ciphertext, password) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(password));
  const iv = new Uint8Array(ciphertext.slice(0, 16));
  const encryptedData = ciphertext.slice(16);
  const cryptoKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-CBC' }, false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-CBC', iv }, cryptoKey, encryptedData);
}

// ============================================================
// Crypto helpers
// ============================================================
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