import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { task_id, result } = await req.json();

    if (!task_id) {
      return Response.json({ success: false, error: 'task_id é obrigatório' }, { status: 200 });
    }

    const now = new Date().toISOString();
    const status = result?.success === false ? 'failed' : 'completed';

    // Buscar a tarefa para verificar tipo e parametros (backup)
    const task = await base44.asServiceRole.entities.AssetTask.get(task_id).catch(() => null);

    await base44.asServiceRole.entities.AssetTask.update(task_id, {
      status,
      result: result || {},
      executed_at: now,
    });

    // Se for tarefa de backup, atualizar BackupHistory e BackupJob
    if (task && task.task_type && task.task_type.startsWith('backup_')) {
      try {
        const params = task.parameters || {};
        const jobId = params.backup_job_id;
        const sizeMb = result?.size_mb || 0;
        const completedAt = now;
        const startedAt = task.created_date || now;
        const durationMs = Math.max(0, new Date(completedAt).getTime() - new Date(startedAt).getTime());
        const backupStatus = status === 'completed' ? 'success' : 'failed';

        if (task.task_type === 'backup_restore') {
          // Restore: criar novo registro de historico (run_type: restore)
          // NAO atualizar o backup original nem o total do job
          const originalHistory = params.backup_history_id
            ? await base44.asServiceRole.entities.BackupHistory.get(params.backup_history_id).catch(() => null)
            : null;
          if (jobId) {
            const job = await base44.asServiceRole.entities.BackupJob.get(jobId).catch(() => null);
            await base44.asServiceRole.entities.BackupHistory.create({
              backup_job_id: jobId,
              client_id: job?.client_id || originalHistory?.client_id || '',
              asset_id: task.asset_id || originalHistory?.asset_id || '',
              hostname: task.hostname || originalHistory?.hostname || '',
              storage_connection_id: originalHistory?.storage_connection_id || job?.storage_connection_id || '',
              run_type: 'restore',
              status: backupStatus,
              started_at: startedAt,
              completed_at: completedAt,
              duration_ms: durationMs,
              files_backed_up: result?.files_backed_up || 0,
              size_mb: 0,
              error_message: result?.message || null,
              backup_file_path: params.backup_file_path || null,
            }).catch(() => null);
          }
        } else {
          // Backup normal: atualizar historico e job existentes
          const historyId = params.backup_history_id;
          if (historyId) {
            await base44.asServiceRole.entities.BackupHistory.update(historyId, {
              status: backupStatus,
              completed_at: completedAt,
              duration_ms: durationMs,
              files_backed_up: result?.files_backed_up || 0,
              size_mb: sizeMb,
              error_message: result?.message || result?.error || null,
              backup_file_path: result?.backup_file_path || null,
            }).catch(() => null);
          }

          if (jobId) {
            const job = await base44.asServiceRole.entities.BackupJob.get(jobId).catch(() => null);
            if (job) {
              const newTotal = (job.total_backup_size_mb || 0) + sizeMb;
              await base44.asServiceRole.entities.BackupJob.update(jobId, {
                last_run_status: backupStatus === 'success' ? 'success' : 'failed',
                last_run_size_mb: sizeMb,
                total_backup_size_mb: newTotal,
              }).catch(() => null);
            }
          }
        }
      } catch (e) { /* nao falhar o submit por erro de historico */ }
    }

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});