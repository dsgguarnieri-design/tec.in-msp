import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !/password|secret|token|access_key|credential/i.test(key)).map(([key, item]) => [key, sanitize(item)]));
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const isRateLimit = error => /rate limit|too many requests|429/i.test(String(error?.message || error));
async function withRateLimitRetry(operation, attempts = 4) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isRateLimit(error) || attempt === attempts - 1) throw error;
      await sleep(250 * (2 ** attempt));
    }
  }
  throw lastError;
}

const entityReads = new Map();
async function readCached(key, operation) {
  const now = Date.now();
  for (const [name,item] of entityReads) if (item.expires <= now) entityReads.delete(name);
  const cached = entityReads.get(key);
  if (cached) return cached.promise;
  if (entityReads.size >= 32) entityReads.delete(entityReads.keys().next().value);
  const promise = withRateLimitRetry(operation);
  entityReads.set(key,{promise,expires:now+(key.startsWith('BackupJob:') ? 10000 : 30000)});
  try { return await promise; } catch(error) { entityReads.delete(key); throw error; }
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Não autorizado' }, { status: 401 });
    const admin = user.role === 'admin';
    if (!admin && user.permissions?.['backup.read'] !== true) return Response.json({ success: false, error: 'Permissão backup.read obrigatória' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const section = ['saas', 'audit', 'partners'].includes(body.section) ? body.section : 'core';
    const filter = body.include_demo === true ? { is_demo: true } : { is_demo: { $ne: true } };
    const entities = base44.asServiceRole.entities;
    const cacheScope = body.include_demo === true ? 'demo' : 'live';
    const clients = await readCached('Client:'+cacheScope, () => entities.Client.filter(filter, '-created_date', 500));
    const email = String(user.email || '').toLowerCase();
    const allowed = clients.filter(client => admin || (client.shared_with || []).some(value => String(value).toLowerCase() === email));
    const clientIds = new Set(allowed.map(client => client.id));
    const scope = list => list.filter(value => clientIds.has(value.client_id));
    const [connections, jobs] = await Promise.all([
      readCached('StorageConnection:'+cacheScope, () => entities.StorageConnection.filter(filter, '-created_date', 500)),
      readCached('BackupJob:'+cacheScope, () => entities.BackupJob.filter(filter, '-created_date', 500)),
    ]);
    await sleep(75);
    const [history, assets] = await Promise.all([
      readCached('BackupHistory:'+cacheScope, () => entities.BackupHistory.filter(filter, '-started_at', 500)),
      readCached('Asset:'+cacheScope, () => entities.Asset.filter(filter, '-updated_date', 500)),
    ]);
    await sleep(75);
    const partners = section === 'partners' && admin ? await readCached('Partner:'+cacheScope, () => entities.Partner.filter(filter, '-created_date', 500)) : null;
    const sources = section === 'saas' ? await readCached('SaaSSource', () => entities.SaaSSource.list('-created_date', 500)) : null;
    const audit = section === 'audit' ? await readCached('AuditLog:'+cacheScope, () => entities.AuditLog.filter(filter, '-created_date', 300)) : null;
    const visibleJobs = scope(jobs);
    // Limpeza de execucoes orfas: sem andamento do agente por mais de 24h
    // (mesmo prazo de expiracao das tarefas de backup no pollAssetTasks),
    // o registro "running" e um fantasma que deixa o cartao preso em
    // "EXECUTANDO" e o botao Cancelar sem acao. Encerra automaticamente.
    const ORPHAN_RUN_MS = 24 * 60 * 60 * 1000;
    // Consulta direta (nao depende da pagina de 500 da tela): cobre fantasmas
    // de jobs excluidos e registros fora do escopo visivel
    const orphanCutoff = new Date(Date.now() - ORPHAN_RUN_MS).toISOString();
    const orphanRuns = (await entities.BackupHistory
      .filter({ status: 'running', started_at: { $lt: orphanCutoff } }, '-started_at', 100)
      .catch(() => []))
      .filter(run => run.started_at && Date.now() - new Date(run.started_at).getTime() > ORPHAN_RUN_MS);
    const orphanRunIds = new Set(orphanRuns.map(run => run.id));
    const orphanJobIds = new Set(orphanRuns.map(run => run.backup_job_id).filter(Boolean));
    for (const run of orphanRuns) {
      await entities.BackupHistory.update(run.id, {
        status: 'cancelled',
        completed_at: new Date().toISOString(),
        error_message: run.error_message || 'Execução encerrada automaticamente: o agente não reportou andamento'
      }).catch(() => null);
    }
    for (const job of visibleJobs) {
      const staleJob = job.last_run_at && Date.now() - new Date(job.last_run_at).getTime() > ORPHAN_RUN_MS;
      if (job.last_run_status === 'running' && (orphanJobIds.has(job.id) || staleJob)) {
        await entities.BackupJob.update(job.id, { last_run_status: 'cancelled' }).catch(() => null);
      }
    }
    const uiJobs = visibleJobs.map(job => job.last_run_status === 'running' && (orphanJobIds.has(job.id) || (job.last_run_at && Date.now() - new Date(job.last_run_at).getTime() > ORPHAN_RUN_MS)) ? { ...job, last_run_status: 'cancelled' } : job);
    const uiHistory = (history || []).map(run => orphanRunIds.has(run.id)
      ? { ...run, status: 'cancelled', error_message: run.error_message || 'Execução encerrada automaticamente: o agente não reportou andamento' }
      : run);
    const activeTasks = uiJobs.filter(job => job.last_run_status === 'running').map(job => ({ id: 'job:' + job.id, backup_job_id: job.id, status: 'running', task_type: 'backup' }));
    return Response.json({
      success: true,
      connections: scope(connections).map(connection => ({ ...sanitize(connection), has_credentials: Boolean(connection.secret_access_key || connection.cloud_access_token || connection.smb_password) })),
      jobs: uiJobs.map(job => ({ ...sanitize(job), has_encryption_password: Boolean(job.encryption_password), has_source_password: Boolean(job.source_password) })),
      history: sanitize(scope(uiHistory)),
      clients: allowed.map(client => ({ id: client.id, name: client.name })),
      assets: scope(assets).map(asset => ({ id: asset.id, hostname: asset.hostname, client_id: asset.client_id, operating_system: asset.operating_system, status: asset.status, last_seen_at: asset.last_seen_at, registered_by_agent: asset.registered_by_agent, agent_version: asset.agent_version })),
      partners: sanitize(partners || []),
      sources: scope(sources || []).map(source => ({ ...sanitize(source), has_encryption_password: Boolean(source.encryption_password) })),
      audit: sanitize(scope(audit || [])),
      active_tasks: activeTasks,
    });
  } catch (error) {
    const limited = error.status === 429 || error.response?.status === 429 || isRateLimit(error);
    return Response.json({ success: false, error: String(error.message || error) }, { status: limited ? 429 : 500, headers: limited ? {'Retry-After':'5','Cache-Control':'no-store'} : {'Cache-Control':'no-store'} });
  }
}