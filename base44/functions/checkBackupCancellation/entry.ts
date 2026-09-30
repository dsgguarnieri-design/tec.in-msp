import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

const CANCELLABLE_TYPES = new Set(['backup_full', 'backup_incremental', 'backup_baremetal']);

export default async function (req) {
  try {
    if (req.method !== 'POST') return Response.json({ success: false, tasks: [], error: 'Method not allowed' }, { status: 200 });
    const configuredSecret = Deno.env.get('AGENT_SHARED_SECRET');
    const agentSecret = req.headers.get('x-agent-secret');
    if (!configuredSecret || !agentSecret || agentSecret !== configuredSecret) {
      return Response.json({ success: false, tasks: [], error: 'Não autorizado' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { action = 'poll', hostname, client_id, task_ids = [] } = body;
    if (!hostname || !client_id) return Response.json({ success: false, tasks: [], error: 'Identificação do agente incompleta' }, { status: 200 });

    const assets = await base44.asServiceRole.entities.Asset.filter({ hostname, client_id }, '-created_date', 1);
    const asset = assets?.[0];
    if (!asset) return Response.json({ success: false, tasks: [], error: 'Ativo não encontrado' }, { status: 200 });

    if (action === 'poll') {
      const requested = await base44.asServiceRole.entities.AssetTask.filter(
        { asset_id: asset.id, status: 'cancel_requested' },
        '-created_date',
        20,
      ).catch(() => []);
      const tasks = requested
        .filter(task => CANCELLABLE_TYPES.has(task.task_type))
        .map(task => ({ id: task.id, backup_job_id: task.backup_job_id || task.parameters?.backup_job_id || '' }));
      return Response.json({ success: true, tasks }, { status: 200 });
    }

    if (action !== 'confirm') return Response.json({ success: false, tasks: [], error: 'Ação inválida' }, { status: 200 });
    const confirmed = [];
    for (const taskId of Array.isArray(task_ids) ? task_ids : []) {
      const task = await base44.asServiceRole.entities.AssetTask.get(taskId).catch(() => null);
      if (!task || task.asset_id !== asset.id || task.status !== 'cancel_requested' || !CANCELLABLE_TYPES.has(task.task_type)) continue;

      const now = new Date().toISOString();
      const params = task.parameters || {};
      await base44.asServiceRole.entities.AssetTask.update(task.id, {
        status: 'cancelled',
        executed_at: now,
        result: { success: false, cancelled: true, message: 'Backup cancelado pelo usuário' },
      });
      if (params.backup_history_id) {
        await base44.asServiceRole.entities.BackupHistory.update(params.backup_history_id, {
          status: 'cancelled',
          completed_at: now,
          error_message: 'Backup cancelado pelo usuário',
        }).catch(() => null);
      }
      const jobId = task.backup_job_id || params.backup_job_id;
      if (jobId) {
        await base44.asServiceRole.entities.BackupJob.update(jobId, {
          last_run_status: 'cancelled',
          retry_count: 0,
        }).catch(() => null);
      }
      confirmed.push(task.id);
    }
    return Response.json({ success: true, confirmed }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, tasks: [], error: String(error.message || error) }, { status: 200 });
  }
}

