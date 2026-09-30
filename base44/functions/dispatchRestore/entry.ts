import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) {
      return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });
    }

    const { history_id, restore_selected_files, restore_path } = await req.json();
    if (!history_id) {
      return Response.json({ success: false, error: 'history_id é obrigatório' }, { status: 200 });
    }

    const history = await base44.asServiceRole.entities.BackupHistory.get(history_id).catch(() => null);
    if (!history) {
      return Response.json({ success: false, error: 'Registro de backup não encontrado' }, { status: 200 });
    }

    if (!history.backup_file_path) {
      return Response.json({ success: false, error: 'Caminho do backup não disponível neste registro' }, { status: 200 });
    }

    if (!history.asset_id) {
      return Response.json({ success: false, error: 'Backup não vinculado a um ativo' }, { status: 200 });
    }

    const storage = await base44.asServiceRole.entities.StorageConnection
      .get(history.storage_connection_id).catch(() => null);
    if (!storage || storage.status === 'disconnected') {
      return Response.json({ success: false, error: 'Storage indisponível ou desconectado' }, { status: 200 });
    }

    const job = history.backup_job_id
      ? await base44.asServiceRole.entities.BackupJob.get(history.backup_job_id).catch(() => null)
      : null;

    const destination = String(restore_path || 'C:\\RestoredBackup').trim();
    if (!/^[A-Za-z]:\\[^:*?"<>|]+/.test(destination) || destination.length <= 3) {
      return Response.json({ success: false, error: 'Informe uma pasta local válida para a restauração' }, { status: 200 });
    }

    const task = await base44.asServiceRole.entities.AssetTask.create({
      asset_id: history.asset_id,
      hostname: history.hostname || '',
      task_type: 'backup_restore',
      backup_job_id: history.backup_job_id || '',
      parameters: {
        backup_job_id: history.backup_job_id || '',
        backup_history_id: history.id,
        storage_connection_id: history.storage_connection_id || '',
        storage_type: storage.storage_type,
        endpoint: storage.endpoint || '',
        region: storage.region || '',
        bucket: storage.bucket || '',
        access_key_id: storage.access_key_id || '',
        secret_access_key: storage.secret_access_key || '',
        backup_file_path: history.backup_file_path,
        encryption_enabled: job?.encryption_enabled !== false,
        encryption_password: job?.encryption_password || '',
        restore_path: destination,
        restore_selected_files: restore_selected_files || [],
      },
      requested_by: user.email || 'admin',
    });

    return Response.json({ success: true, task_id: task.id }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

