import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { s3ListKeysWithSizes } from "../../shared/s3Crypto.ts";
import { inspectBackupSample, MAX_SAMPLE_BYTES } from "../../shared/backupSample.ts";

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

        const objects = await s3ListKeysWithSizes(storage.endpoint,storage.region,storage.bucket,storage.access_key_id,storage.secret_access_key,lastBackup.backup_file_path);
        const candidates = objects.filter(f=>!f.key.endsWith('/') && !f.key.includes('/_manifests/') && !f.key.endsWith('/.enc') && f.size>0 && f.size<=MAX_SAMPLE_BYTES);
        if (!candidates.length) throw new Error('Nenhum arquivo elegível para amostra de até 16 MB; verificação integral ainda necessária');
        const randomKey = candidates[Math.floor(Math.random()*candidates.length)].key;
        const sample = await inspectBackupSample(storage,source,randomKey);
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
          metadata: { verified, scope:"primary_sample", file: randomKey, ...sample }
        }).catch(() => {});

        results.push({
          source_id: source.id,
          provider: source.provider,
          verified,
          scope: "primary_sample",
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
      checked: results.length,
      verified: results.filter(r=>r.verified).length,
      scope: "primary_sample",
      results
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});