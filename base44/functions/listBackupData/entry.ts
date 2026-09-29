import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([k]) => !/password|secret|token|access_key|credential/i.test(k)).map(([k,v]) => [k,sanitize(v)]));
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({success:false,error:'Não autorizado'}, {status:401});
    const admin = user.role === 'admin';
    if (!admin && user.permissions?.['backup.read'] !== true) return Response.json({success:false,error:'Permissão backup.read obrigatória'}, {status:403});
    const body = await req.json().catch(() => ({}));
    const filter = body.include_demo === true ? {is_demo:true} : {is_demo:{$ne:true}};
    const e = base44.asServiceRole.entities;
    const clients = await e.Client.filter(filter,'-created_date',500);
    const email = String(user.email || '').toLowerCase();
    const allowed = clients.filter(c => admin || (c.shared_with || []).some(v => String(v).toLowerCase() === email));
    const ids = new Set(allowed.map(c => c.id));
    const scope = list => list.filter(v => ids.has(v.client_id));
    const [connections,jobs,history,assets,partners,sources,audit] = await Promise.all([
      e.StorageConnection.filter(filter,'-created_date',500),
      e.BackupJob.filter(filter,'-created_date',500),
      e.BackupHistory.filter(filter,'-started_at',500),
      e.Asset.filter(filter,'-updated_date',500),
      admin ? e.Partner.filter(filter,'-created_date',500) : [],
      e.SaaSSource.list('-created_date',500),
      e.AuditLog.filter(filter,'-created_date',500)
    ]);
    return Response.json({
      success:true,
      connections:scope(connections).map(c => ({...sanitize(c),has_credentials:Boolean(c.secret_access_key || c.cloud_access_token || c.smb_password)})),
      jobs:scope(jobs).map(j=>({...sanitize(j),has_encryption_password:Boolean(j.encryption_password),has_source_password:Boolean(j.source_password)})), history:sanitize(scope(history)),
      clients:allowed.map(c=>({id:c.id,name:c.name})),
      assets:scope(assets).map(a=>({id:a.id,hostname:a.hostname,client_id:a.client_id,operating_system:a.operating_system,status:a.status,last_seen_at:a.last_seen_at,registered_by_agent:a.registered_by_agent,agent_version:a.agent_version})),
      partners:sanitize(partners),
      sources:scope(sources).map(s=>({...sanitize(s),has_encryption_password:Boolean(s.encryption_password)})),
      audit:sanitize(scope(audit))
    });
  } catch (error) { return Response.json({success:false,error:String(error.message || error)}, {status:500}); }
}
