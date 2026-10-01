import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { s3ListCommonPrefixes, s3ListKeys, s3ListKeysWithSizes, s3DeleteObject, s3Download, decryptData } from "../../shared/s3Crypto.ts";

import { localJobPrefix, readLocalManifest, referencedLocalObjects } from "../../shared/localSnapshots.ts";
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
      // Históricos SaaS não são jobs de endpoint; nunca remover sua cadeia aqui.
      if (!job) continue;
      const retentionPolicy = job?.retention_policy || 'simple';
      const retentionDays = Number(job?.retention_days ?? 30);

      const completedAt = h.completed_at || h.started_at;
      if (!completedAt) continue;

      const ageDays = (now.getTime() - new Date(completedAt).getTime()) / (24 * 60 * 60 * 1000);

      // Retenção zero significa preservar todas as versões deste job.
      if (retentionPolicy === 'simple' && retentionDays === 0) continue;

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
            details.push({ history_id: h.id, error: 'Falha S3 DELETE; histórico preservado', path: h.backup_file_path });
            continue;
          }
        }
      }

      await base44.asServiceRole.entities.BackupHistory.delete(h.id).catch(() => {});
      deleted++;
    }

    // Versioned local files are shared between complete snapshot catalogs.
    // Never collect objects while a job is active or any catalog is unreadable.
    for (const job of jobs) {
      if (job.last_run_status === 'running') continue;
      try {
        const active = await base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job.id }, '-created_date', 500);
        if (active.length === 500 || active.some(t => ['pending', 'running', 'cancel_requested'].includes(t.status))) continue;
        const storage = await base44.asServiceRole.entities.StorageConnection.get(job.storage_connection_id);
        if (!storage || storage.storage_type !== 's3_compatible') continue;
        const args = [storage.endpoint || '', storage.region || '', storage.bucket || '', storage.access_key_id || '', storage.secret_access_key || ''];
        const prefix = localJobPrefix(job.id);
        const catalogs = await s3ListKeys(...args, prefix + 'snapshots/');
        const manifests = [];
        for (const key of catalogs) manifests.push(await readLocalManifest(storage, key, job.id));
        const referenced = referencedLocalObjects(manifests);
        const objects = await s3ListKeysWithSizes(...args, prefix + 'objects/');
        let freed = 0;
        for (const object of objects) {
          if (!object.key.startsWith(prefix + 'objects/') || referenced.has(object.key)) continue;
          const age = Date.now() - Date.parse(object.last_modified);
          if (!Number.isFinite(age) || age < 86400000) continue;
          const current = await base44.asServiceRole.entities.BackupJob.get(job.id);
          if (current.last_run_status === 'running') break;
          await s3DeleteObject(...args, object.key);
          freed += object.size;
        }
        if (freed) {
          await base44.asServiceRole.entities.BackupJob.update(job.id, {
            total_backup_size_mb: Math.max(0, (job.total_backup_size_mb || 0) - freed / 1048576),
          });
        }
      } catch (error) {
        s3Errors++;
        details.push({ job_id: job.id, error: 'Limpeza local preservada: ' + String(error.message || error) });
      }
    }

    // ===== Retenção de cópias SaaS: pastas por data no bucket =====
    const saas = { folders: 0, keys: 0, errors: 0 };
    const retentionDeadline = Date.now() + 3.5 * 60 * 1000;
    const saasSources = await base44.asServiceRole.entities.SaaSSource
      .filter({ status: 'connected' }, '-created_date', 100).catch(() => []);

    for (const source of saasSources) {
      if (Date.now() > retentionDeadline) break;
      const retentionDays = Number(source.retention_days ?? 30);
      if (!retentionDays || !source.tenant_id) continue;
      const storage = await base44.asServiceRole.entities.StorageConnection
        .get(source.destination_storage_id).catch(() => null);
      if (!storage || storage.storage_type !== 's3_compatible' || !storage.access_key_id) continue;
      const s3 = [storage.endpoint || '', storage.region || '', storage.bucket || '',
        storage.access_key_id || '', storage.secret_access_key || ''];

      const basePrefix = `saas/${source.provider}/${source.tenant_id}/`;
      let prefixes = [];
      try { prefixes = await s3ListCommonPrefixes(...s3, basePrefix); } catch (_e) { saas.errors++; continue; }
      const dateFolders = prefixes
        .map(p => (p.split('/')[3] || ''))
        .filter(seg => /^\d{4}-\d{2}-\d{2}$/.test(seg))
        .sort();
      const cutoffMs = Date.now() - retentionDays * 86400000;
      const cutoff = new Date(cutoffMs).toISOString().slice(0, 10);
      const sourcePart = String(source.id || 'legacy').replace(/[^a-zA-Z0-9@._-]/g, '_').slice(0, 120) || 'legacy';
      const snapshotPrefix = `${basePrefix}_manifests/snapshots/${sourcePart}/`;
      const snapshotKeys = await s3ListKeys(...s3, snapshotPrefix).catch(() => null);
      if (!snapshotKeys?.length) {
        details.push({ source_id: source.id, retention: 'preserved', reason: 'Cópias legadas sem snapshots: dependências não comprovadas' });
        continue;
      }

      const enc = !!(source.encryption_enabled && source.encryption_password);
      const sortedSnapshots = [...snapshotKeys].sort((a, b) => {
        const aId = a.slice(snapshotPrefix.length).split('-')[0];
        const bId = b.slice(snapshotPrefix.length).split('-')[0];
        return Number(aId || 0) - Number(bId || 0);
      });
      const newestSnapshotKey = sortedSnapshots[sortedSnapshots.length - 1];
      const expiredSnapshotKeys = [];
      const referencedFolders = new Set();
      const referencedObjects = new Set();
      const registerFiles = (files) => {
        for (const file of Object.values(files || {})) {
          if (!file?.key || !file.key.startsWith(basePrefix)) continue;
          referencedFolders.add(file.key.slice(basePrefix.length).split('/')[0]);
          referencedObjects.add(file.key + (enc ? '.enc' : ''));
        }
      };

      // Primeiro calcula todas as dependências; qualquer manifesto inválido
      // interrompe a limpeza (fail closed). O snapshot mais recente é mantido
      // mesmo se a retenção estiver temporariamente configurada muito curta.
      let dependencyError = false;
      for (const mk of sortedSnapshots) {
        try {
          const raw = await s3Download(...s3, mk);
          const decoded = mk.endsWith('.enc') ? await decryptData(raw, source.encryption_password) : raw;
          const snapshot = JSON.parse(new TextDecoder().decode(decoded));
          if (!snapshot.complete || snapshot.source_id !== source.id || !snapshot.created_at || !snapshot.files) {
            dependencyError = true;
            break;
          }
          const keep = new Date(snapshot.created_at).getTime() >= cutoffMs || mk === newestSnapshotKey;
          if (keep) registerFiles(snapshot.files);
          else expiredSnapshotKeys.push(mk);
        } catch { dependencyError = true; break; }
      }
      if (dependencyError) { saas.errors++; continue; }

      // Latest e lastfull também protegem objetos necessários às próximas
      // execuções, mesmo que já não pertençam a um snapshot retido.
      let protectedFolder = dateFolders[dateFolders.length - 1] || '';
      try {
        for (const name of ['manifest-lastfull', 'manifest-latest']) {
          const key = `${basePrefix}_manifests/${name}.json${enc ? '.enc' : ''}`;
          const raw = await s3Download(...s3, key);
          const decoded = enc ? await decryptData(raw, source.encryption_password) : raw;
          const manifest = JSON.parse(new TextDecoder().decode(decoded));
          if (manifest?.folder) protectedFolder = manifest.folder.split('/')[3] || protectedFolder;
          registerFiles(manifest?.files);
        }
      } catch (_e) { saas.errors++; continue; }

      // Só agora remove manifestos expirados e, em seguida, objetos físicos
      // sem qualquer referência. Conteúdo compartilhado por vários horários
      // permanece uma única vez no storage.
      for (const mk of expiredSnapshotKeys) {
        if (Date.now() > retentionDeadline) break;
        try { await s3DeleteObject(...s3, mk); saas.keys++; saas.snapshots = (saas.snapshots || 0) + 1; }
        catch (_e) { saas.errors++; }
      }
      const objectPrefix = `${basePrefix}_objects/${sourcePart}/`;
      const physicalObjects = await s3ListKeys(...s3, objectPrefix).catch(() => null);
      if (physicalObjects === null) { saas.errors++; continue; }
      for (const key of physicalObjects) {
        if (Date.now() > retentionDeadline) break;
        if (referencedObjects.has(key)) continue;
        try { await s3DeleteObject(...s3, key); saas.keys++; saas.objects = (saas.objects || 0) + 1; }
        catch (_e) { saas.errors++; }
      }

      // O legado continua legível e só é removido quando nenhum snapshot/latest
      // aponta para a pasta e ela já ultrapassou a retenção.
      for (const seg of dateFolders) {
        if (Date.now() > retentionDeadline) break;
        if (seg >= cutoff || seg === protectedFolder || referencedFolders.has(seg)) continue;
        const folderPrefix = `${basePrefix}${seg}/`;
        let keys = [];
        try { keys = await s3ListKeys(...s3, folderPrefix); } catch (_e) { saas.errors++; continue; }
        for (const k of keys) {
          try { await s3DeleteObject(...s3, k); saas.keys++; } catch (_e) { saas.errors++; }
          if (Date.now() > retentionDeadline) break;
        }
        if (keys.length > 0) saas.folders++;
      }
    }

    return Response.json({ success: true, deleted, s3Errors, saas, details: details.slice(0, 20) }, { status: 200 });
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