import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { measureStorageUsage } from '../../shared/storageUsage.ts';

export default async function(req) {
  try {
    if (req.method !== 'POST') return Response.json({ success: false }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') return Response.json({ success: false, error: 'Acesso restrito a administradores' }, { status: user ? 403 : 401 });
    const entities = base44.asServiceRole.entities;
    const connections = await entities.StorageConnection.list('-created_date', 500);
    const demos = await entities.Client.filter({ is_demo: true }, '-created_date', 500);
    const demoIds = new Set(demos.map(c => c.id));
    const measurements = [], failed = [];
    for (const conn of connections) {
      if (conn.is_demo || demoIds.has(conn.client_id) || conn.status === 'disconnected') continue;
      if (!['s3_compatible', 'tecin_managed'].includes(conn.storage_type) || !conn.bucket || !conn.access_key_id || !conn.secret_access_key) continue;
      const age = Date.now() - Date.parse(conn.storage_usage_updated_at || '');
      if (Number.isFinite(age) && age >= 0 && age < 4 * 60 * 1000) {
        measurements.push({ id: conn.id, storage_used_gb: conn.storage_used_gb, storage_usage_updated_at: conn.storage_usage_updated_at });
        continue;
      }
      try { measurements.push(await measureStorageUsage(entities, conn)); }
      catch (error) {
        // Preserve the previous value on incomplete S3 listings, network failures or 429.
        failed.push({ id: conn.id });
        if (error.status === 429 || /rate limit|429/i.test(String(error.message))) break;
      }
    }
    return Response.json({ success: true, measurements, failed });
  } catch (error) {
    const limited = error.status === 429 || /rate limit|429/i.test(String(error.message));
    return Response.json({ success: false, error: limited ? 'Medição temporariamente limitada' : 'Não foi possível atualizar o armazenamento' }, { status: limited ? 429 : 500 });
  }
}
