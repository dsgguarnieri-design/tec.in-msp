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

    // Group history by job for tiered retention
    const historyByJob = new Map();
    for (const h of allHistory) {
      if (h.status === 'running') continue;
      if (!historyByJob.has(h.backup_job_id)) historyByJob.set(h.backup_job_id, []);
      historyByJob.get(h.backup_job_id).push(h);
    }

    // Pre-compute which history IDs to keep for tiered (GFS) jobs
    const keepIds = new Set();
    for (const [jobId, histories] of historyByJob) {
      const job = jobMap.get(jobId);
      if (!job || (job.retention_policy || 'simple') !== 'tiered') continue;

      const dailyDays = job.retention_daily_days || 7;
      const weeklyWeeks = job.retention_weekly_weeks || 4;
      const monthlyMonths = job.retention_monthly_months || 12;

      const sorted = [...histories].sort((a, b) => {
        const aT = new Date(a.completed_at || a.started_at).getTime();
        const bT = new Date(b.completed_at || b.started_at).getTime();
        return bT - aT;
      });

      const seenWeeks = new Set();
      const seenMonths = new Set();
      for (const h of sorted) {
        const completedAt = h.completed_at || h.started_at;
        if (!completedAt) continue;
        const ageDays = (now.getTime() - new Date(completedAt).getTime()) / (24 * 60 * 60 * 1000);

        if (ageDays <= dailyDays) { keepIds.add(h.id); continue; }

        const weekKey = getWeekKey(new Date(completedAt));
        if (ageDays <= weeklyWeeks * 7 && !seenWeeks.has(weekKey)) {
          seenWeeks.add(weekKey);
          keepIds.add(h.id);
          continue;
        }

        const monthKey = new Date(completedAt).toISOString().slice(0, 7);
        if (ageDays <= monthlyMonths * 30 && !seenMonths.has(monthKey)) {
          seenMonths.add(monthKey);
          keepIds.add(h.id);
          continue;
        }
      }
    }

    let deleted = 0;
    let s3Errors = 0;
    const details = [];

    for (const h of allHistory) {
      if (h.status === 'running') continue;

      const job = jobMap.get(h.backup_job_id);
      const retentionPolicy = job?.retention_policy || 'simple';
      const retentionDays = job?.retention_days || 30;

      const completedAt = h.completed_at || h.started_at;
      if (!completedAt) continue;

      const ageDays = (now.getTime() - new Date(completedAt).getTime()) / (24 * 60 * 60 * 1000);

      if (retentionPolicy === 'tiered') {
        if (keepIds.has(h.id)) continue;
        const dailyDays = job?.retention_daily_days || 7;
        if (ageDays <= dailyDays) continue;
      } else {
        if (ageDays <= retentionDays) continue;
      }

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

function getWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNum}`;
}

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