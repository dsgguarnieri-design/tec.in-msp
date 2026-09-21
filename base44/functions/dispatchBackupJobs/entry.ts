import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const manualJobId = body?.job_id; // disparo manual de um job especifico

    // Security: manual dispatch requires admin authentication (scheduled runs have no job_id)
    if (manualJobId) {
      const user = await base44.auth.me().catch(() => null);
      if (!user || user.role !== 'admin') {
        return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
      }
    }

    const now = new Date();
    const intervals = {
      hourly: 60 * 60 * 1000,
      every_6h: 6 * 60 * 60 * 1000,
      daily: 24 * 60 * 60 * 1000,
      weekly: 7 * 24 * 60 * 60 * 1000,
      monthly: 30 * 24 * 60 * 60 * 1000,
    };

    // Buscar jobs ativos
    const jobs = await base44.asServiceRole.entities.BackupJob.filter(
      { status: 'active' },
      '-created_date',
      100
    );

    const dispatched = [];
    const skipped = [];

    for (const job of jobs) {
      // Phase 1: apenas jobs vinculados a um ativo (maquina especifica)
      if (!job.asset_id) {
        skipped.push({ job_id: job.id, reason: 'sem asset_id' });
        continue;
      }

      // Se disparo manual, processar apenas o job solicitado
      if (manualJobId && job.id !== manualJobId) continue;

      const isManual = !!manualJobId;

      // Verificar se esta devido (apenas para agendamento automatico)
      if (!isManual) {
        if (job.last_run_status === 'running') {
          skipped.push({ job_id: job.id, reason: 'em execucao' });
          continue;
        }
        const interval = intervals[job.schedule] || intervals.daily;
        const lastRun = job.last_run_at ? new Date(job.last_run_at).getTime() : 0;
        if (now.getTime() - lastRun < interval) {
          continue; // ainda nao esta devido
        }
      }

      // Verificar se ja existe tarefa pendente para este job
      const existingPending = await base44.asServiceRole.entities.AssetTask.filter(
        { backup_job_id: job.id, status: 'pending' },
        '-created_date',
        1
      );
      if (existingPending && existingPending.length > 0) {
        skipped.push({ job_id: job.id, reason: 'tarefa pendente existente' });
        continue;
      }

      // Buscar storage connection
      const storage = await base44.asServiceRole.entities.StorageConnection
        .get(job.storage_connection_id).catch(() => null);
      if (!storage || storage.status === 'disconnected') {
        skipped.push({ job_id: job.id, reason: 'storage indisponivel' });
        continue;
      }

      // Para OneDrive: refresh token se disponível, senão usar token existente, senão connector OAuth
      let cloudAccessToken = storage.cloud_access_token || '';
      if (storage.storage_type === 'onedrive' && storage.cloud_refresh_token) {
        try {
          const refreshRes = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_id: Deno.env.get('ONEDRIVE_CLIENT_ID'),
              client_secret: Deno.env.get('ONEDRIVE_CLIENT_SECRET'),
              refresh_token: storage.cloud_refresh_token,
              grant_type: 'refresh_token',
              scope: 'Files.ReadWrite.All offline_access User.Read',
            }),
          });
          const tokens = await refreshRes.json();
          if (tokens.access_token) {
            cloudAccessToken = tokens.access_token;
            await base44.asServiceRole.entities.StorageConnection.update(storage.id, {
              cloud_access_token: tokens.access_token,
              cloud_refresh_token: tokens.refresh_token || storage.cloud_refresh_token,
            });
          }
        } catch (e) { /* refresh failed, fallback below */ }
      }
      if (storage.storage_type === 'onedrive' && !cloudAccessToken) {
        try {
          const conn = await base44.asServiceRole.connectors.getConnection('one_drive');
          cloudAccessToken = conn?.access_token || '';
          if (cloudAccessToken) {
            await base44.asServiceRole.entities.StorageConnection.update(storage.id, {
              cloud_access_token: cloudAccessToken,
            });
          }
        } catch (e) { /* OneDrive connector indisponivel */ }
      }

      // Buscar asset para obter hostname
      const asset = await base44.asServiceRole.entities.Asset
        .get(job.asset_id).catch(() => null);
      if (!asset) {
        skipped.push({ job_id: job.id, reason: 'ativo nao encontrado' });
        continue;
      }

      const hostname = job.hostname || asset.hostname;
      const backupType = job.backup_type || 'incremental';
      const taskType = backupType === 'full' ? 'backup_full' : backupType === 'baremetal' ? 'backup_baremetal' : 'backup_incremental';
      const runType = isManual ? 'manual' : backupType;

      // Criar registro de historico (running)
      const history = await base44.asServiceRole.entities.BackupHistory.create({
        backup_job_id: job.id,
        client_id: job.client_id,
        asset_id: job.asset_id,
        hostname,
        storage_connection_id: job.storage_connection_id,
        run_type: runType,
        status: 'running',
        started_at: now.toISOString(),
      });

      // Criar tarefa para o agente executar
      const task = await base44.asServiceRole.entities.AssetTask.create({
        asset_id: job.asset_id,
        hostname,
        task_type: taskType,
        backup_job_id: job.id,
        parameters: {
          backup_job_id: job.id,
          backup_history_id: history.id,
          storage_connection_id: storage.id,
          storage_type: storage.storage_type,
          subfolder: storage.subfolder || '',
          source_paths: job.source_paths || [],
          encryption_enabled: job.encryption_enabled !== false,
          backup_type: backupType,
          last_backup_at: job.last_run_at || '',
          retention_days: job.retention_days || 30,
          database_backup_enabled: job.database_backup_enabled || false,
          // Credenciais do storage — sem elas o agente nao consegue gravar no destino
          endpoint: storage.endpoint || '',
          region: storage.region || '',
          bucket: storage.bucket || '',
          access_key_id: storage.access_key_id || '',
          secret_access_key: storage.secret_access_key || '',
          subfolder: storage.subfolder || '',
          cloud_access_token: cloudAccessToken || '',
          encryption_password: job.encryption_password || '',
          local_path: storage.local_path || '',
          smb_path: storage.smb_path || '',
          smb_username: storage.smb_username || '',
          smb_password: storage.smb_password || '',
        },
        requested_by: isManual ? (body?.requested_by || 'manual') : 'system',
      });

      // Atualizar job
      await base44.asServiceRole.entities.BackupJob.update(job.id, {
        last_run_at: now.toISOString(),
        last_run_status: 'running',
      });

      dispatched.push({ job_id: job.id, task_id: task.id, history_id: history.id });
    }

    return Response.json({
      success: true,
      dispatched: dispatched.length,
      skipped: skipped.length,
      details: { dispatched, skipped },
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});