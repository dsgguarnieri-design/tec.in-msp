import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [jobs, history, clients] = await Promise.all([
      base44.asServiceRole.entities.BackupJob.list('-created_date', 500),
      base44.asServiceRole.entities.BackupHistory.list('-started_at', 500),
      base44.asServiceRole.entities.Client.list('-created_date', 500),
    ]);

    const clientMap = new Map(clients.map(c => [c.id, c]));

    // Overall metrics
    const activeJobs = jobs.filter(j => j.status === 'active');
    const neverRanJobs = jobs.filter(j => !j.last_run_at || j.last_run_status === 'never');
    const failedLast24h = history.filter(h =>
      h.status === 'failed' && h.started_at && new Date(h.started_at) > yesterday
    );
    const successfulBackups = history.filter(h => h.status === 'success');
    const successRate = history.length > 0
      ? Math.round((successfulBackups.length / history.length) * 100)
      : 0;
    const avgDurationMs = successfulBackups.length > 0
      ? Math.round(successfulBackups.reduce((sum, h) => sum + (h.duration_ms || 0), 0) / successfulBackups.length)
      : 0;
    const totalSizeMb = jobs.reduce((sum, j) => sum + (j.total_backup_size_mb || 0), 0);

    // Per-client breakdown
    const clientStats = new Map();
    for (const job of jobs) {
      const cid = job.client_id;
      if (!clientStats.has(cid)) {
        clientStats.set(cid, {
          client_id: cid,
          client_name: clientMap.get(cid)?.name || '—',
          total_jobs: 0,
          active_jobs: 0,
          success_count: 0,
          failed_count: 0,
          total_count: 0,
          never_ran: 0,
          last_run_at: null,
        });
      }
      const cs = clientStats.get(cid);
      cs.total_jobs++;
      if (job.status === 'active') cs.active_jobs++;
      if (!job.last_run_at || job.last_run_status === 'never') cs.never_ran++;
      if (job.last_run_at && (!cs.last_run_at || new Date(job.last_run_at) > new Date(cs.last_run_at))) {
        cs.last_run_at = job.last_run_at;
      }
    }
    for (const h of history) {
      const cs = clientStats.get(h.client_id);
      if (!cs) continue;
      cs.total_count++;
      if (h.status === 'success') cs.success_count++;
      if (h.status === 'failed') cs.failed_count++;
    }
    const perClient = Array.from(clientStats.values()).map(cs => ({
      ...cs,
      success_rate: cs.total_count > 0 ? Math.round((cs.success_count / cs.total_count) * 100) : 0,
    })).sort((a, b) => b.total_jobs - a.total_jobs);

    // Overdue jobs (active, not running, past due)
    const intervals = {
      hourly: 60 * 60 * 1000,
      every_6h: 6 * 60 * 60 * 1000,
      daily: 24 * 60 * 60 * 1000,
      weekly: 7 * 24 * 60 * 60 * 1000,
      monthly: 30 * 24 * 60 * 60 * 1000,
    };
    const overdueJobs = activeJobs.filter(j => {
      if (j.last_run_status === 'running') return false;
      const interval = intervals[j.schedule] || intervals.daily;
      const lastRun = j.last_run_at ? new Date(j.last_run_at).getTime() : 0;
      return (now.getTime() - lastRun) > interval;
    }).map(j => ({
      job_id: j.id,
      job_name: j.job_name,
      client_name: clientMap.get(j.client_id)?.name || '—',
      schedule: j.schedule,
      last_run_at: j.last_run_at,
      last_run_status: j.last_run_status,
    }));

    return Response.json({
      success: true,
      summary: {
        total_jobs: jobs.length,
        active_jobs: activeJobs.length,
        never_ran_jobs: neverRanJobs.length,
        failed_24h: failedLast24h.length,
        success_rate: successRate,
        avg_duration_ms: avgDurationMs,
        total_size_gb: Math.round((totalSizeMb / 1024) * 10) / 10,
        total_backups_run: history.length,
      },
      per_client: perClient,
      overdue_jobs: overdueJobs,
      failed_recent: failedLast24h.slice(0, 10).map(h => ({
        history_id: h.id,
        job_name: jobs.find(j => j.id === h.backup_job_id)?.job_name || '—',
        client_name: clientMap.get(h.client_id)?.name || '—',
        hostname: h.hostname,
        error: h.error_message,
        started_at: h.started_at,
      })),
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});