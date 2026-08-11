import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

// Rate limiting simples em memória (por IP): 30 req/min
const rateLimitMap = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 30;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (rateLimitMap.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    rateLimitMap.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  rateLimitMap.set(ip, timestamps);
  return false;
}

function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
}

Deno.serve(async (req) => {
  try {
    if (isRateLimited(clientIp(req))) {
      return Response.json({ success: false, error: 'Limite de requisições excedido. Tente novamente em instantes.' }, { status: 200 });
    }

    // API key auth via header or query param
    const apiKey = req.headers.get('x-api-key') || new URL(req.url).searchParams.get('api_key');
    const expectedKey = Deno.env.get('BACKUP_API_KEY');

    if (!expectedKey) {
      return Response.json({ success: false, error: 'API key não configurada no servidor' }, { status: 200 });
    }
    if (apiKey !== expectedKey) {
      return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const [jobs, history, connections, clients] = await Promise.all([
      base44.asServiceRole.entities.BackupJob.list('-created_date', 500),
      base44.asServiceRole.entities.BackupHistory.list('-started_at', 200),
      base44.asServiceRole.entities.StorageConnection.list('-created_date', 500),
      base44.asServiceRole.entities.Client.list('-created_date', 500),
    ]);

    const clientMap = new Map(clients.map(c => [c.id, c]));
    const failedRecent = history.filter(h =>
      h.status === 'failed' && h.started_at && new Date(h.started_at) > yesterday
    );
    const successfulBackups = history.filter(h => h.status === 'success');
    const successRate = history.length > 0
      ? Math.round((successfulBackups.length / history.length) * 100)
      : 0;

    const jobStatus = jobs.map(j => {
      const client = clientMap.get(j.client_id);
      const lastHistory = history.find(h => h.backup_job_id === j.id);
      const intervalMs = { hourly: 3600000, every_6h: 21600000, daily: 86400000, weekly: 604800000, monthly: 2592000000 }[j.schedule] || 86400000;
      const lastRun = j.last_run_at ? new Date(j.last_run_at).getTime() : 0;
      const isOverdue = j.status === 'active' && j.last_run_status !== 'running' && (now.getTime() - lastRun) > intervalMs;

      return {
        job_name: j.job_name,
        client: client?.name || null,
        hostname: j.hostname || null,
        schedule: j.schedule,
        backup_type: j.backup_type,
        status: j.status,
        last_run_at: j.last_run_at,
        last_run_status: j.last_run_status,
        last_run_size_mb: j.last_run_size_mb,
        last_error: lastHistory?.error_message || null,
        overdue: isOverdue,
        retry_count: j.retry_count || 0,
      };
    });

    return Response.json({
      success: true,
      generated_at: now.toISOString(),
      summary: {
        total_jobs: jobs.length,
        active_jobs: jobs.filter(j => j.status === 'active').length,
        success_rate: successRate,
        failed_24h: failedRecent.length,
        total_storage_connections: connections.filter(c => c.status === 'connected').length,
        total_size_gb: Math.round(jobs.reduce((s, j) => s + (j.total_backup_size_mb || 0), 0) / 1024 * 10) / 10,
      },
      jobs: jobStatus,
      recent_failures: failedRecent.slice(0, 20).map(h => ({
        job_name: jobs.find(j => j.id === h.backup_job_id)?.job_name || null,
        client: clientMap.get(h.client_id)?.name || null,
        hostname: h.hostname,
        error: h.error_message,
        started_at: h.started_at,
      })),
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});