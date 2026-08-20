import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const now = new Date();
    const intervals = {
      hourly: 60 * 60 * 1000,
      every_6h: 6 * 60 * 60 * 1000,
      daily: 24 * 60 * 60 * 1000,
      weekly: 7 * 24 * 60 * 60 * 1000,
      monthly: 30 * 24 * 60 * 60 * 1000,
    };
    const GRACE = 60 * 60 * 1000;
    const COOLDOWN = 24 * 60 * 60 * 1000;

    const jobs = await base44.asServiceRole.entities.BackupJob.filter(
      { status: 'active', is_demo: { $ne: true } }, '-created_date', 100
    );

    const users = await base44.asServiceRole.entities.User.list('-created_date', 50);
    const adminEmails = users.filter(u => u.role === 'admin' && u.email).map(u => u.email);
    if (adminEmails.length === 0) {
      return Response.json({ success: true, alerts: 0, reason: 'no admins' }, { status: 200 });
    }

    let alerts = 0;

    for (const job of jobs) {
      // Dados de demonstração nunca podem gerar comunicação externa.
      if (job?.is_demo === true) continue;
      if (!job.asset_id) continue;

      const interval = intervals[job.schedule] || intervals.daily;
      const lastRun = job.last_run_at ? new Date(job.last_run_at).getTime() : 0;
      const overdue = (now.getTime() - lastRun) > (interval + GRACE);
      const failed = job.last_run_status === 'failed';

      if (!overdue && !failed) continue;

      const lastAlert = job.last_alert_at ? new Date(job.last_alert_at).getTime() : 0;
      if (lastAlert && (now.getTime() - lastAlert) < COOLDOWN) continue;

      const client = await base44.asServiceRole.entities.Client.get(job.client_id).catch(() => null);
      // Defesa adicional para jobs legados que pertençam a uma empresa demo.
      if (client?.is_demo === true) continue;
      const clientName = client?.name || 'Cliente';

      const reason = failed ? 'último backup FALHOU' : 'backup ATRASADO (não executou no prazo)';
      const subject = `[Sentix Vault] Alerta: ${job.job_name} - ${clientName}`;
      const body = [
        'Alerta de Backup - Sentix Vault',
        '',
        `Job: ${job.job_name}`,
        `Cliente: ${clientName}`,
        `Hostname: ${job.hostname || 'N/A'}`,
        `Agendamento: ${job.schedule}`,
        `Status: ${reason}`,
        `Última execução: ${job.last_run_at || 'Nunca'}`,
        `Último status: ${job.last_run_status || 'never'}`,
        '',
        'Acesse o painel Sentix Vault para verificar.',
      ].join('\n');

      for (const email of adminEmails) {
        try {
          await base44.asServiceRole.integrations.Core.SendEmail({ to: email, subject, body });
        } catch (e) { /* skip individual failures */ }
      }

      await base44.asServiceRole.entities.BackupJob.update(job.id, {
        last_alert_at: now.toISOString(),
      }).catch(() => null);

      alerts++;
    }

    return Response.json({ success: true, alerts }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
