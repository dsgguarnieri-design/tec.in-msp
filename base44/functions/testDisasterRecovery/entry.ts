import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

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

    const sources = await base44.asServiceRole.entities.SaaSSource
      .filter({ last_backup_status: 'success' }, '-created_date', 50);

    const results = [];
    let totalTested = 0;
    let totalPassed = 0;
    let totalFailed = 0;

    for (const source of sources) {
      try {
        const client = await base44.asServiceRole.entities.Client.get(source.client_id).catch(() => null);
        if (client?.is_demo === true) continue;
        const storage = await base44.asServiceRole.entities.StorageConnection
          .get(source.destination_storage_id).catch(() => null);
        if (!storage) throw new Error('Storage nao encontrado');
        if (storage?.is_demo === true) continue;

        const histories = await base44.asServiceRole.entities.BackupHistory
          .filter({ backup_job_id: source.id, status: 'success' }, '-completed_at', 1);
        if (!histories || histories.length === 0) continue;

        const lastBackup = histories[0];
        if (!lastBackup.backup_file_path) continue;

        const objectKeys = await s3ListObjects(
          storage.endpoint, storage.region, storage.bucket,
          storage.access_key_id, storage.secret_access_key,
          lastBackup.backup_file_path
        );
        if (objectKeys.length === 0) continue;

        // Baixar arquivo aleatorio
        const randomKey = objectKeys[Math.floor(Math.random() * objectKeys.length)];
        const fileData = await s3Download(
          storage.endpoint, storage.region, storage.bucket,
          storage.access_key_id, storage.secret_access_key,
          randomKey
        );

        // Test restore: descriptografar se necessario
        let restoredData = fileData;
        let restoreOk = false;
        let restoreError = '';

        if (randomKey.endsWith('.enc') && source.encryption_enabled && source.encryption_password) {
          try {
            restoredData = await decryptData(fileData, source.encryption_password);
            restoreOk = restoredData.byteLength > 0;
          } catch (e) {
            restoreError = `Falha na descriptografia: ${e.message}`;
          }
        } else {
          restoreOk = fileData.byteLength > 0;
        }

        // Validar conteudo restaurado (nao deve ser todo zeros = corrupcao)
        if (restoreOk) {
          const sampleSize = Math.min(1024, restoredData.byteLength);
          const sample = new Uint8Array(restoredData.slice(0, sampleSize));
          let nonZero = 0;
          for (let i = 0; i < sample.length; i++) {
            if (sample[i] !== 0) nonZero++;
          }
          if (nonZero === 0 && sampleSize > 0) {
            restoreOk = false;
            restoreError = 'Dados restaurados contem apenas bytes nulos (possivel corrupcao)';
          }
        }

        totalTested++;
        if (restoreOk) totalPassed++; else totalFailed++;

        // Atualizar fonte
        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_dr_test_at: new Date().toISOString(),
          last_dr_test_status: restoreOk ? 'success' : 'failed'
        }).catch(() => {});

        // Audit log
        const clientName = client?.name || 'Cliente';

        await base44.asServiceRole.entities.AuditLog.create({
          action: restoreOk ? 'dr_test_passed' : 'dr_test_failed',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Teste DR [${clientName}]: ${restoreOk ? 'SUCESSO' : 'FALHA'} - ${source.provider} (${randomKey.split('/').pop()})${restoreError ? ' - ' + restoreError : ''}`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { file_tested: randomKey, size_bytes: fileData.byteLength, restore_ok: restoreOk, error: restoreError }
        }).catch(() => {});

        results.push({
          source_id: source.id,
          provider: source.provider,
          passed: restoreOk,
          file_tested: randomKey.split('/').pop(),
          error: restoreError
        });
      } catch (error) {
        totalTested++;
        totalFailed++;
        results.push({ source_id: source.id, provider: source.provider, passed: false, error: error.message });
      }
    }

    // Email de resumo
    if (totalTested > 0) {
      const summary = results.map(r =>
        `${r.provider}: ${r.passed ? '✅ OK' : '❌ FALHA'}${r.error ? ' - ' + r.error : ''}`
      ).join('\n');

      await base44.asServiceRole.integrations.Core.SendEmail({
        to: user.email,
        subject: `Teste de Disaster Recovery - ${totalPassed}/${totalTested} passaram`,
        body: `<h2>Relatorio de Teste de Disaster Recovery</h2>
               <p><strong>Data:</strong> ${new Date().toLocaleString('pt-BR')}</p>
               <p><strong>Total testado:</strong> ${totalTested}</p>
               <p><strong>Sucessos:</strong> ${totalPassed}</p>
               <p><strong>Falhas:</strong> ${totalFailed}</p>
               <hr><pre>${summary}</pre>`
      }).catch(() => {});
    }

    return Response.json({ success: true, tested: totalTested, passed: totalPassed, failed: totalFailed, results }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

// ============================================================
// S3 helpers (mesmo padrao do verifySaaSBackup)
// ============================================================
async function s3ListObjects(endpoint, region, bucket, accessKey, secretKey, prefix) {
  const service = 's3';
  const regionVal = region || 'us-east-1';
  const epHost = (endpoint || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!epHost || !bucket) throw new Error('Endpoint e bucket sao obrigatorios');
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const emptyHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const encodedPrefix = encodeURIComponent(prefix);
  const canonicalUri = `/${bucket}`;
  const canonicalHeaders = `host:${epHost}\nx-amz-content-sha256:${emptyHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = `GET\n${canonicalUri}\nlist-type=2&max-keys=10&prefix=${encodedPrefix}\n${canonicalHeaders}\n${signedHeaders}\n${emptyHash}`;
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
  const resp = await fetch(listUrl, { method: 'GET', headers: { 'Authorization': authHeader, 'x-amz-content-sha256': emptyHash, 'x-amz-date': amzDate } });
  if (!resp.ok) throw new Error(`S3 ListObjects falhou: ${resp.status}`);
  const xmlText = await resp.text();
  const keys = [];
  const keyRegex = /<Key>([^<]+)<\/Key>/g;
  let match;
  while ((match = keyRegex.exec(xmlText)) !== null) keys.push(match[1]);
  return keys;
}

async function s3Download(endpoint, region, bucket, accessKey, secretKey, objectKey) {
  const service = 's3';
  const regionVal = region || 'us-east-1';
  const epHost = (endpoint || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!epHost || !bucket) throw new Error('Endpoint e bucket sao obrigatorios');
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
  const resp = await fetch(downloadUrl, { method: 'GET', headers: { 'Authorization': authHeader, 'x-amz-content-sha256': emptyHash, 'x-amz-date': amzDate } });
  if (!resp.ok) throw new Error(`S3 Download falhou: ${resp.status}`);
  return await resp.arrayBuffer();
}

async function decryptData(ciphertext, password) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(password));
  const iv = new Uint8Array(ciphertext.slice(0, 16));
  const encryptedData = ciphertext.slice(16);
  const cryptoKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-CBC' }, false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-CBC', iv }, cryptoKey, encryptedData);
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