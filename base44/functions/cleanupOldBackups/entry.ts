import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const now = new Date();

    const jobs = await base44.asServiceRole.entities.BackupJob.list('-created_date', 500);
    const jobMap = new Map(jobs.map(j => [j.id, j]));

    const allHistory = await base44.asServiceRole.entities.BackupHistory.list('-completed_at', 500);

    let deleted = 0;
    let s3Errors = 0;
    const details = [];

    for (const h of allHistory) {
      if (h.status === 'running') continue;

      const job = jobMap.get(h.backup_job_id);
      const retentionDays = job?.retention_days || 30;

      const completedAt = h.completed_at || h.started_at;
      if (!completedAt) continue;

      const ageMs = now.getTime() - new Date(completedAt).getTime();
      const ageDays = ageMs / (24 * 60 * 60 * 1000);
      if (ageDays <= retentionDays) continue;

      if (h.backup_file_path && h.storage_connection_id) {
        const storage = await base44.asServiceRole.entities.StorageConnection
          .get(h.storage_connection_id).catch(() => null);

        if (storage && storage.storage_type === 's3_compatible' && storage.access_key_id) {
          const s3Deleted = await s3Delete(
            storage.endpoint || '',
            storage.region || '',
            storage.bucket || '',
            storage.access_key_id || '',
            storage.secret_access_key || '',
            h.backup_file_path
          ).catch(() => false);

          if (!s3Deleted) {
            s3Errors++;
            details.push({ history_id: h.id, error: 'Falha S3 DELETE', path: h.backup_file_path });
          }
        }
      }

      await base44.asServiceRole.entities.BackupHistory.delete(h.id).catch(() => {});
      deleted++;
    }

    return Response.json({ success: true, deleted, s3Errors, details: details.slice(0, 20) }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

async function sha256Hex(data: string): Promise<string> {
  const encoder = new TextEncoder();
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(data));
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, data);
  return new Uint8Array(sig);
}

function bufToHex(buf: Uint8Array): string {
  return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function s3Delete(endpoint: string, region: string, bucket: string, accessKey: string, secretKey: string, objectKey: string): Promise<boolean> {
  const service = 's3';
  const regionVal = region || 'us-east-1';
  const epHost = endpoint.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const dateStamp = amzDate.substring(0, 8);
  const payloadHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const canonicalUri = `/${bucket}/${objectKey}`;
  const canonicalHeaders = `host:${epHost}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = `DELETE\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;

  const encoder = new TextEncoder();
  const crHash = await sha256Hex(canonicalRequest);
  const scope = `${dateStamp}/${regionVal}/${service}/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${crHash}`;

  const kDate = await hmacSha256(encoder.encode('AWS4' + secretKey), encoder.encode(dateStamp));
  const kRegion = await hmacSha256(kDate, encoder.encode(regionVal));
  const kService = await hmacSha256(kRegion, encoder.encode(service));
  const kSigning = await hmacSha256(kService, encoder.encode('aws4_request'));
  const signature = bufToHex(await hmacSha256(kSigning, encoder.encode(stringToSign)));

  const authHeader = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const url = `https://${epHost}/${bucket}/${objectKey}`;

  const resp = await fetch(url, {
    method: 'DELETE',
    headers: {
      'Authorization': authHeader,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    },
  });
  return resp.status >= 200 && resp.status < 300;
}