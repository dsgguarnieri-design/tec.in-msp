import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);

    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const allHistory = await base44.asServiceRole.entities.BackupHistory.list('-completed_at', 100);
    const eligible = allHistory.filter(h =>
      h.status === 'success' &&
      h.backup_file_path &&
      h.asset_id &&
      h.run_type !== 'restore' &&
      h.completed_at && new Date(h.completed_at) > new Date(since)
    );

    if (eligible.length === 0) {
      return Response.json({ success: true, verified: 0, reason: 'no eligible backups' }, { status: 200 });
    }

    const target = eligible[Math.floor(Math.random() * eligible.length)];

    const storage = await base44.asServiceRole.entities.StorageConnection
      .get(target.storage_connection_id).catch(() => null);
    if (!storage) {
      return Response.json({ success: false, error: 'Storage não encontrado' }, { status: 200 });
    }

    const job = target.backup_job_id
      ? await base44.asServiceRole.entities.BackupJob.get(target.backup_job_id).catch(() => null)
      : null;

    const task = await base44.asServiceRole.entities.AssetTask.create({
      asset_id: target.asset_id,
      hostname: target.hostname || '',
      task_type: 'backup_verify',
      backup_job_id: target.backup_job_id || '',
      parameters: {
        backup_job_id: target.backup_job_id || '',
        backup_history_id: target.id,
        storage_type: storage.storage_type,
        endpoint: storage.endpoint || '',
        region: storage.region || '',
        bucket: storage.bucket || '',
        access_key_id: storage.access_key_id || '',
        secret_access_key: storage.secret_access_key || '',
        backup_file_path: target.backup_file_path,
        encryption_enabled: job?.encryption_enabled !== false,
        encryption_password: job?.encryption_password || '',
      },
      requested_by: 'system',
    });

    return Response.json({ success: true, task_id: task.id, target_history: target.id }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});