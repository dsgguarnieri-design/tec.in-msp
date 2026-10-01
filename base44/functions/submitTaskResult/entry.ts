import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { task_id, result, hostname, client_id } = await req.json().catch(() => ({}));

    if (!task_id) {
      return Response.json({ success: false, error: 'task_id é obrigatório' }, { status: 200 });
    }

    const now = new Date().toISOString();
    const status = result?.success === false ? 'failed' : 'completed';

    // Buscar a tarefa para verificar tipo e parametros (backup)
    const task = await base44.asServiceRole.entities.AssetTask.get(task_id).catch(() => null);

    if (!task) {
      return Response.json({ success: false, error: 'Task not found' }, { status: 404 });
    }
    if (task.status === 'completed' || task.status === 'failed') {
      return Response.json({ success: true, duplicate: true });
    }
    if (task.status === 'cancel_requested' || task.status === 'cancelled') {
      return Response.json({ success: true, cancelled: true, ignored: true });
    }
    if (hostname && task.hostname && hostname !== task.hostname) {
      return Response.json({ success: false, error: 'Task does not belong to this device' }, { status: 403 });
    }
    if (client_id && task.asset_id) {
      const asset = await base44.asServiceRole.entities.Asset.get(task.asset_id).catch(() => null);
      if (!asset || asset.client_id !== client_id) {
        return Response.json({ success: false, error: 'Task does not belong to this company' }, { status: 403 });
      }
    }

    const params = task.parameters || {};
    const jobId = params.backup_job_id || task.backup_job_id || '';
    const sizeMb = Math.max(0, Number(result?.size_mb) || 0);
    const uploadedMb = status === 'completed' ? Math.max(0, Number(result?.uploaded_size_mb ?? sizeMb) || 0) : 0;
    const completedAt = now;
    const startedAt = task.claimed_at || task.created_date || now;
    const durationMs = Math.max(0, new Date(completedAt).getTime() - new Date(startedAt).getTime());
    const backupStatus = status === 'completed' ? 'success' : 'failed';

    await base44.asServiceRole.entities.AssetTask.update(task_id, {
      status,
      result: result || {},
      executed_at: now,
    });

    // Se for tarefa de backup, atualizar BackupHistory e BackupJob
    if (task.task_type && task.task_type.startsWith('backup_')) {
      try {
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
        } else if (task.task_type !== 'backup_verify') {
          // Backup normal: atualizar historico e job existentes
          const historyId = params.backup_history_id;
          if (historyId) {
            await base44.asServiceRole.entities.BackupHistory.update(historyId, {
              status: backupStatus,
              completed_at: completedAt,
              duration_ms: durationMs,
              files_backed_up: result?.files_backed_up || 0,
              size_mb: sizeMb,
              uploaded_size_mb: uploadedMb,
              snapshot_format: result?.snapshot_format || 'legacy-zip',
              error_message: result?.message || result?.error || null,
              backup_file_path: result?.backup_file_path || null,
            }).catch(() => null);
          }

          if (jobId) {
            const job = await base44.asServiceRole.entities.BackupJob.get(jobId).catch(() => null);
            if (job) {
              const newTotal = (job.total_backup_size_mb || 0) + uploadedMb;
              await base44.asServiceRole.entities.BackupJob.update(jobId, {
                last_run_status: backupStatus === 'success' ? 'success' : 'failed',
                last_run_size_mb: sizeMb,
                total_backup_size_mb: newTotal,
              }).catch(() => null);
            }
          }
        }
      } catch (e) { /* nao falhar o submit por erro de historico */ }

      // Retry automatico: se backup falhou e ainda ha tentativas restantes
      let suppressFailureEmail = false;
      if (backupStatus === 'failed' && jobId && task.task_type !== 'backup_restore' && task.task_type !== 'backup_verify' && !params.is_retry) {
        try {
          const job = jobId ? await base44.asServiceRole.entities.BackupJob.get(jobId).catch(() => null) : null;
          const retryCount = (job?.retry_count || 0) + 1;
          if (retryCount <= 2) {
            await base44.asServiceRole.entities.BackupJob.update(jobId, { retry_count: retryCount }).catch(() => null);
            const retryHistory = await base44.asServiceRole.entities.BackupHistory.create({
              backup_job_id: jobId,
              client_id: job?.client_id || '',
              asset_id: task.asset_id || '',
              hostname: task.hostname || '',
              storage_connection_id: job?.storage_connection_id || '',
              run_type: params.backup_type === 'full' ? 'full' : 'incremental',
              status: 'running',
              started_at: new Date().toISOString(),
            }).catch(() => null);
            const retryParams = { ...params, is_retry: true };
            if (retryHistory) retryParams.backup_history_id = retryHistory.id;
            await base44.asServiceRole.entities.AssetTask.create({
              asset_id: task.asset_id,
              hostname: task.hostname,
              task_type: task.task_type,
              backup_job_id: jobId,
              parameters: retryParams,
              requested_by: 'system_retry',
            }).catch(() => null);
            suppressFailureEmail = true;
          } else {
            await base44.asServiceRole.entities.BackupJob.update(jobId, { retry_count: 0 }).catch(() => null);
          }
        } catch (e) { /* nao falhar o submit por erro de retry */ }
      }

      // Enviar e-mail de alerta se backup falhou (nao restore nem verify, nao retry suprimido)
      if (backupStatus === 'failed' && task.task_type !== 'backup_restore' && task.task_type !== 'backup_verify' && !suppressFailureEmail) {
        try {
          const job = jobId ? await base44.asServiceRole.entities.BackupJob.get(jobId).catch(() => null) : null;
          const client = job?.client_id ? await base44.asServiceRole.entities.Client.get(job.client_id).catch(() => null) : null;
          const users = await base44.asServiceRole.entities.User.list('-created_date', 50);
          const adminEmails = users.filter(u => u.role === 'admin' && u.email).map(u => u.email);
          const errorMsg = result?.message || result?.error || 'Erro desconhecido';
          const subject = `[Sentix Vault] FALHA: ${job?.job_name || 'Backup'} - ${client?.name || ''}`;
          const body = [
            'Um backup falhou durante a execução.',
            '',
            `Job: ${job?.job_name || 'N/A'}`,
            `Cliente: ${client?.name || 'N/A'}`,
            `Hostname: ${task.hostname || 'N/A'}`,
            `Erro: ${errorMsg}`,
            '',
            'Acesse o painel Sentix Vault para verificar.',
          ].join('\n');
          for (const email of adminEmails) {
            await base44.asServiceRole.integrations.Core.SendEmail({ to: email, subject, body }).catch(() => null);
          }
        } catch (e) { /* nao falhar o submit por erro de email */ }
      }

      // Enviar e-mail se verificacao de integridade falhou
      if (backupStatus === 'failed' && task.task_type === 'backup_verify') {
        try {
          const job = jobId ? await base44.asServiceRole.entities.BackupJob.get(jobId).catch(() => null) : null;
          const client = job?.client_id ? await base44.asServiceRole.entities.Client.get(job.client_id).catch(() => null) : null;
          const users = await base44.asServiceRole.entities.User.list('-created_date', 50);
          const adminEmails = users.filter(u => u.role === 'admin' && u.email).map(u => u.email);
          const subject = `[Sentix Vault] CORROMPIDO: ${job?.job_name || 'Backup'} - ${client?.name || ''}`;
          const body = [
            'ALERTA: Verificação de integridade falhou!',
            '',
            `Job: ${job?.job_name || 'N/A'}`,
            `Cliente: ${client?.name || 'N/A'}`,
            `Hostname: ${task.hostname || 'N/A'}`,
            `Arquivo: ${task.parameters?.backup_file_path || 'N/A'}`,
            `Erro: ${result?.message || 'Backup corrompido ou indisponível'}`,
            '',
            'O backup pode estar corrompido. Acesse o painel para verificar.',
          ].join('\n');
          for (const email of adminEmails) {
            await base44.asServiceRole.integrations.Core.SendEmail({ to: email, subject, body }).catch(() => null);
          }
        } catch (e) { /* nao falhar o submit */ }
      }
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
});

