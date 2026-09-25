import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { s3ListKeysWithSizes } from "../../shared/s3Crypto.ts";
import { inspectBackupSample, inspectStoredRangeSample, MAX_SAMPLE_BYTES } from "../../shared/backupSample.ts";
import { loadManifest } from "../../shared/saasUpload.ts";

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

        // Backups v2 guardam os dados físicos em _objects e o caminho lógico no
        // manifesto. Listar apenas backup_file_path (pasta por data) devolvia
        // zero objetos mesmo com o snapshot completo.
        const latest = await loadManifest(storage, source, 'manifest-latest').catch(() => null);
        let objects = Object.values(latest?.files || {}).map(entry => {
          if (!entry?.key) return null;
          const physicalKey = String(entry.key);
          const key = source.encryption_enabled && !physicalKey.endsWith('.enc')
            ? `${physicalKey}.enc` : physicalKey;
          return {
            key,
            size: Number(entry.size || 0),
            name: String(entry.logical_key || entry.key).split('/').pop()
          };
        }).filter(f => f?.key && f.size > 0);

        // Compatibilidade com cópias legadas anteriores ao manifesto v2.
        if (!objects.length) {
          objects = (await s3ListKeysWithSizes(
            storage.endpoint,storage.region,storage.bucket,
            storage.access_key_id,storage.secret_access_key,lastBackup.backup_file_path
          )).filter(f=>!f.key.endsWith('/') && !f.key.includes('/_manifests/') && !f.key.endsWith('/.enc') && f.size>0)
            .map(f => ({...f, name:f.key.split('/').pop()}));
        }
        if (!objects.length) throw new Error('Nenhum arquivo foi encontrado no manifesto do backup');

        const completeCandidates = objects.filter(f => f.size <= MAX_SAMPLE_BYTES);
        const candidatePool = completeCandidates.length ? completeCandidates : objects;
        const selected = candidatePool[Math.floor(Math.random()*candidatePool.length)];
        const randomKey = selected.key;
        const sample = completeCandidates.length
          ? await inspectBackupSample(storage,source,randomKey)
          : await inspectStoredRangeSample(storage,randomKey);
        const scope = completeCandidates.length ? 'primary_sample' : 'primary_range_sample';
        const verified = true;

        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_verified_at: new Date().toISOString(),
          last_verify_status: verified ? 'success' : 'failed'
        });

        await base44.asServiceRole.entities.AuditLog.create({
          action: 'saas_backup_verified',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Verificação amostral SaaS (não integral): ${verified ? 'OK' : 'FALHA'} (${randomKey.split('/').pop()})`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { verified, scope, file: randomKey, ...sample }
        }).catch(() => {});

        results.push({
          source_id: source.id,
          provider: source.provider,
          verified,
          scope,
          file_checked: selected.name || randomKey.split('/').pop(),
          sampled_bytes: sample.sampled_bytes || sample.stored_bytes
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
      checked: results.length,
      verified: results.filter(r=>r.verified).length,
      scope: "primary_sample_or_range",
      results
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

