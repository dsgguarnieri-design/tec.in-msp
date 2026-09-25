import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { loadManifest } from '../../shared/saasUpload.ts';
import { encodeS3Path } from '../../shared/s3Crypto.ts';

const MAX_SCAN_OBJECT_BYTES = 16 * 1024 * 1024;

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

    const filter = manualSourceId
      ? { id: manualSourceId, last_backup_status: 'success' }
      : { last_backup_status: 'success' };
    const sources = await base44.asServiceRole.entities.SaaSSource.filter(filter, '-created_date', 50);

    const results = [];

    for (const source of sources) {
      try {
        const client = await base44.asServiceRole.entities.Client.get(source.client_id).catch(() => null);
        if (client?.is_demo === true) continue;
        const storage = await base44.asServiceRole.entities.StorageConnection
          .get(source.destination_storage_id).catch(() => null);
        if (!storage) throw new Error('Storage de destino nao encontrado');
        if (storage?.is_demo === true) continue;

        const histories = await base44.asServiceRole.entities.BackupHistory
          .filter({ backup_job_id: source.id, status: 'success' }, '-completed_at', 2);
        if (!histories || histories.length === 0) throw new Error('Nenhum backup concluido encontrado');

        const lastBackup = histories[0];
        if (!lastBackup.backup_file_path) throw new Error('Caminho do backup nao disponivel');

        // No layout v2 os objetos são deduplicados em _objects. A pasta
        // backup_file_path pode ficar vazia embora o snapshot tenha arquivos.
        const latest = await loadManifest(storage, source, 'manifest-latest').catch(() => null);
        const objectKeys = Object.values(latest?.files || {}).map(entry => {
          if (!entry?.key || Number(entry.size || 0) <= 0 || Number(entry.size || 0) > MAX_SCAN_OBJECT_BYTES) return null;
          const key = String(entry.key);
          return source.encryption_enabled && !key.endsWith('.enc') ? `${key}.enc` : key;
        }).filter(Boolean);
        if (objectKeys.length === 0) {
          throw new Error('Nenhum arquivo elegível foi encontrado no manifesto para o scan (limite seguro de 16 MB por amostra)');
        }

        // Baixar ate 3 arquivos aleatorios para analise de entropia
        const sampleSize = Math.min(3, objectKeys.length);
        const sampledKeys = [];
        const usedIndices = new Set();
        for (let i = 0; i < sampleSize; i++) {
          let idx;
          do { idx = Math.floor(Math.random() * objectKeys.length); } while (usedIndices.has(idx));
          usedIndices.add(idx);
          sampledKeys.push(objectKeys[idx]);
        }

        let maxEntropy = 0;
        let totalEntropy = 0;
        let analyzedFiles = 0;
        let decryptionFailures = 0;
        let decompressionFailures = 0;

        for (const key of sampledKeys) {
          try {
            const fileData = await s3Download(
              storage.endpoint, storage.region, storage.bucket,
              storage.access_key_id, storage.secret_access_key,
              key
            );

            let dataToAnalyze = fileData;
            if (key.endsWith('.enc') && source.encryption_enabled && source.encryption_password) {
              try {
                dataToAnalyze = await decryptData(fileData, source.encryption_password);
              } catch (e) {
                // Falha na descriptografia = muito suspeito
                maxEntropy = 8.0;
                decryptionFailures++;
                analyzedFiles++;
                continue;
              }
            }
            // Copias gzipadas tem entropia alta por natureza: descomprime
            // antes da analise para nao gerar falso positivo de ransomware
            if (key.endsWith('.gz') || key.endsWith('.gz.enc')) {
              try {
                dataToAnalyze = await gunzipData(dataToAnalyze);
              } catch (e) {
                maxEntropy = 8.0;
                decompressionFailures++;
                analyzedFiles++;
                continue;
              }
            }

            // Calcular entropia de Shannon (primeiros 64KB para performance)
            const sampleBytes = Math.min(65536, dataToAnalyze.byteLength);
            const sample = new Uint8Array(dataToAnalyze.slice(0, sampleBytes));
            const entropy = calculateEntropy(sample);

            maxEntropy = Math.max(maxEntropy, entropy);
            totalEntropy += entropy;
            analyzedFiles++;
          } catch (e) { /* skip */ }
        }

        if (analyzedFiles === 0) {
          throw new Error('O scan não conseguiu analisar nenhum arquivo; o resultado não pode ser marcado como limpo');
        }
        const avgEntropy = totalEntropy / analyzedFiles;

        // Detecao de anomalias
        const threats = [];

        // Entropia alta (> 7.5 bits/byte) sugere dados criptografados por ransomware
        if (maxEntropy > 7.5) {
          threats.push(`Entropia critica: ${maxEntropy.toFixed(2)} bits/byte (limite 7.5) - possivel criptografia por ransomware`);
        }

        // Queda significativa de arquivos entre backups
        if (histories.length > 1) {
          const prevBackup = histories[1];
          const currentItems = lastBackup.files_backed_up || source.items_backed_up || 0;
          const prevItems = prevBackup.files_backed_up || 0;
          if (prevItems > 0 && currentItems > 0) {
            const dropPct = ((prevItems - currentItems) / prevItems) * 100;
            if (dropPct > 50) {
              threats.push(`Queda de arquivos: ${prevItems} → ${currentItems} (-${dropPct.toFixed(0)}%)`);
            }
          }
        }

        // Falhas de descriptografia
        if (decryptionFailures > 0) {
          threats.push(`${decryptionFailures} arquivo(s) com falha de descriptografia - possivel corrupcao`);
        }

        // Falhas de descompressao (copias gzipadas corrompidas)
        if (decompressionFailures > 0) {
          threats.push(`${decompressionFailures} arquivo(s) com falha de descompressao gzip - possivel corrupcao`);
        }

        const isSuspicious = threats.length > 0;

        // Atualizar fonte
        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_ransomware_scan_at: new Date().toISOString(),
          last_ransomware_status: isSuspicious ? 'suspicious' : 'clean'
        }).catch(() => {});

        // Audit log
        const clientName = client?.name || 'Cliente';

        await base44.asServiceRole.entities.AuditLog.create({
          action: isSuspicious ? 'ransomware_suspected' : 'ransomware_clean',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: isSuspicious
            ? `ALERTA RANSOMWARE [${clientName}]: ${threats.join('; ')}`
            : `Scan anti-ransomware OK [${clientName}]: entropia max ${maxEntropy.toFixed(2)}, ${analyzedFiles} arquivos`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { max_entropy: maxEntropy, avg_entropy: avgEntropy, files_analyzed: analyzedFiles, threats }
        }).catch(() => {});

        // Email de alerta se suspeito
        if (isSuspicious) {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: user.email,
            subject: `🚨 ALERTA RANSOMWARE - ${clientName} (${source.provider})`,
            body: `<h2>Alerta de Possivel Ataque de Ransomware</h2>
                   <p><strong>Cliente:</strong> ${clientName}</p>
                   <p><strong>Fonte:</strong> ${source.provider} - ${source.display_name || source.tenant_id}</p>
                   <p><strong>Ameacas detectadas:</strong></p>
                   <ul>${threats.map(t => `<li>${t}</li>`).join('')}</ul>
                   <p><strong>Entropia maxima:</strong> ${maxEntropy.toFixed(2)} bits/byte</p>
                   <p><strong>Arquivos analisados:</strong> ${analyzedFiles}</p>
                   <hr><p><em>Revise imediatamente os backups e isole a fonte se necessario.</em></p>`
          }).catch(() => {});
        }

        results.push({
          source_id: source.id,
          provider: source.provider,
          suspicious: isSuspicious,
          max_entropy: maxEntropy,
          avg_entropy: avgEntropy,
          files_analyzed: analyzedFiles,
          threats
        });
      } catch (error) {
        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_ransomware_scan_at: new Date().toISOString(),
          last_ransomware_status: 'failed'
        }).catch(() => {});
        results.push({ source_id: source.id, provider: source.provider, suspicious: false, error: error.message });
      }
    }

    return Response.json({ success: true, scanned: results.length, results }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

// ============================================================
// Entropia de Shannon (bits/byte)
// ============================================================
function calculateEntropy(data) {
  const freq = new Array(256).fill(0);
  for (let i = 0; i < data.length; i++) freq[data[i]]++;
  let entropy = 0;
  const len = data.length;
  for (let i = 0; i < 256; i++) {
    if (freq[i] > 0) {
      const p = freq[i] / len;
      entropy -= p * Math.log2(p);
    }
  }
  return entropy;
}

// ============================================================
// S3 ListObjectsV2 (AWS Signature V4)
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

// ============================================================
// S3 GetObject (AWS Signature V4)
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
  const canonicalUri = `/${bucket}/${encodeS3Path(objectKey)}`;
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
  const downloadUrl = `https://${epHost}${canonicalUri}`;
  const resp = await fetch(downloadUrl, { method: 'GET', headers: { 'Authorization': authHeader, 'x-amz-content-sha256': emptyHash, 'x-amz-date': amzDate } });
  if (!resp.ok) throw new Error(`S3 Download falhou: ${resp.status}`);
  return await resp.arrayBuffer();
}

// ============================================================
// Descriptografia AES-256-CBC
// ============================================================
async function decryptData(ciphertext, password) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(password));
  const iv = new Uint8Array(ciphertext.slice(0, 16));
  const encryptedData = ciphertext.slice(16);
  const cryptoKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-CBC' }, false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-CBC', iv }, cryptoKey, encryptedData);
}

// Descompressao gzip de copias comprimidas antes do upload
async function gunzipData(data) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();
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

