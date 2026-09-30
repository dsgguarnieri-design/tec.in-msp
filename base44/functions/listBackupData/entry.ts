import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !/password|secret|token|access_key|credential/i.test(key)).map(([key, item]) => [key, sanitize(item)]));
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ success: false, error: 'Não autorizado' }, { status: 401 });
    const admin = user.role === 'admin';
    if (!admin && user.permissions?.['backup.read'] !== true) return Response.json({ success: false, error: 'Permissão backup.read obrigatória' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const filter = body.include_demo === true ? { is_demo: true } : { is_demo: { $ne: true } };
    const entities = base44.asServiceRole.entities;
    const clients = await entities.Client.filter(filter, '-created_date', 500);
    const email = String(user.email || '').toLowerCase();
    const allowed = clients.filter(client => admin || (client.shared_with || []).some(value => String(value).toLowerCase() === email));
    const clientIds = new Set(allowed.map(client => client.id));
    const scope = list => list.filter(value => clientIds.has(value.client_id));
    const [connections, jobs, history, assets, partners, sources, audit, tasks] = await Promise.all([
      entities.StorageConnection.filter(filter, '-created_date', 500),
      entities.BackupJob.filter(filter, '-created_date', 500),
      entities.BackupHistory.filter(filter, '-started_at', 500),
      entities.Asset.filter(filter, '-updated_date', 500),
      admin ? entities.Partner.filter(filter, '-created_date', 500) : [],
      entities.SaaSSource.list('-created_date', 500),
      entities.AuditLog.filter(filter, '-created_date', 500),
      entities.AssetTask.list('-created_date', 500).catch(() => []),
    ]);
    const visibleJobs = scope(jobs);
    const visibleJobIds = new Set(visibleJobs.map(job => job.id));
    const activeTasks = tasks.filter(task =>
      visibleJobIds.has(task.backup_job_id || task.parameters?.backup_job_id) &&
      ['pending', 'in_progress', 'running', 'cancel_requested'].includes(task.status) &&
      ['backup_full', 'backup_incremental', 'backup_baremetal'].includes(task.task_type)
    ).map(task => ({ id: task.id, backup_job_id: task.backup_job_id || task.parameters?.backup_job_id || '', status: task.status, task_type: task.task_type }));
    return Response.json({
      success: true,
      connections: scope(connections).map(connection => ({ ...sanitize(connection), has_credentials: Boolean(connection.secret_access_key || connection.cloud_access_token || connection.smb_password) })),
      jobs: visibleJobs.map(job => ({ ...sanitize(job), has_encryption_password: Boolean(job.encryption_password), has_source_password: Boolean(job.source_password) })),
      history: sanitize(scope(history)),
      clients: allowed.map(client => ({ id: client.id, name: client.name })),
      assets: scope(assets).map(asset => ({ id: asset.id, hostname: asset.hostname, client_id: asset.client_id, operating_system: asset.operating_system, status: asset.status, last_seen_at: asset.last_seen_at, registered_by_agent: asset.registered_by_agent, agent_version: asset.agent_version })),
      partners: sanitize(partners),
      sources: scope(sources).map(source => ({ ...sanitize(source), has_encryption_password: Boolean(source.encryption_password) })),
      audit: sanitize(scope(audit)),
      active_tasks: activeTasks,
    });
  } catch (error) {
    return Response.json({ success: false, error: String(error.message || error) }, { status: 500 });
  }
}

