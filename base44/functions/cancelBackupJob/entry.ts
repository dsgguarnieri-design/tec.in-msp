import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

const CANCELLABLE_TYPES = new Set(['backup_full', 'backup_incremental', 'backup_baremetal']);

export default async function (req) {
  try {
    if (req.method !== 'POST') return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });
    }

    const { job_id } = await req.json().catch(() => ({}));
    if (!job_id) return Response.json({ success: false, error: 'job_id é obrigatório' }, { status: 200 });

    const job = await base44.asServiceRole.entities.BackupJob.get(job_id).catch(() => null);
    if (!job) return Response.json({ success: false, error: 'Job não encontrado' }, { status: 200 });

    const [pending, running, alreadyRequested] = await Promise.all([
      base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job_id, status: 'pending' }, '-created_date', 20).catch(() => []),
      base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job_id, status: 'running' }, '-created_date', 20).catch(() => []),
      base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job_id, status: 'cancel_requested' }, '-created_date', 20).catch(() => []),
    ]);
    const tasks = [...pending, ...running, ...alreadyRequested]
      .filter((task, index, all) => CANCELLABLE_TYPES.has(task.task_type) && all.findIndex(item => item.id === task.id) === index);

    if (!tasks.length) {
      // Execucao orfa: o agente nao esta mais rodando a tarefa (expirou,
      // caiu ou a maquina ficou offline), mas um registro de historico
      // pode ter ficado preso em "running" — exibe "EXECUTANDO" no cartao.
      // Encerra o registro em vez de devolver erro, liberando o job.
      const staleRuns = await base44.asServiceRole.entities.BackupHistory
        .filter({ backup_job_id: job.id, status: 'running' }, '-started_at', 20).catch(() => []);
      await Promise.all((staleRuns || []).map(run => base44.asServiceRole.entities.BackupHistory.update(run.id, {
        status: 'cancelled',
        completed_at: new Date().toISOString(),
        error_message: run.error_message || 'Execução encerrada: o agente não está mais executando este backup'
      }).catch(() => null)));
      if (job.last_run_status === 'running') {
        await base44.asServiceRole.entities.BackupJob.update(job.id, { last_run_status: 'cancelled' }).catch(() => null);
      }
      return Response.json({ success: true, message: 'Não havia execução ativa do agente. O registro travado em "executando" foi encerrado.' }, { status: 200 });
    }

    for (const task of tasks) {
      if (task.status !== 'cancel_requested') {
        await base44.asServiceRole.entities.AssetTask.update(task.id, {
          status: 'cancel_requested',
          result: { success: false, cancelled: false, message: `Cancelamento solicitado por ${user.email || 'admin'}` },
        });
      }
    }

    return Response.json({
      success: true,
      requested: tasks.length,
      message: 'Pedido enviado ao Sentix Agent. A execução será interrompida em alguns segundos.',
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: String(error.message || error) }, { status: 200 });
  }
}