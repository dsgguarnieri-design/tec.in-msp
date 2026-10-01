import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { s3DeleteObject, s3ListKeys } from '../../shared/s3Crypto.ts';

import { localJobPrefix } from '../../shared/localSnapshots.ts';
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });
    const { job_id } = await req.json().catch(() => ({}));
    if (!job_id) throw new Error('job_id é obrigatório');

    const job = await base44.asServiceRole.entities.BackupJob.get(job_id).catch(() => null);
    if (!job) return Response.json({ success: true, deleted: true }, { status: 200 });
    const active = [
      ...await base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job_id, status: 'pending' }, '-created_date', 10),
      ...await base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job_id, status: 'running' }, '-created_date', 10),
      ...await base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job_id, status: 'cancel_requested' }, '-created_date', 10),
    ];
    if (active.length) throw new Error('Aguarde o backup terminar antes de excluir o job');

    const storage = await base44.asServiceRole.entities.StorageConnection.get(job.storage_connection_id).catch(() => null);
    if (!storage || storage.storage_type !== 's3_compatible') throw new Error('Storage S3 do job não está disponível');
    const history = await base44.asServiceRole.entities.BackupHistory.filter({ backup_job_id: job_id }, '-created_date', 500);
    const objects = await s3ListKeys(storage.endpoint || '', storage.region || '', storage.bucket || '', storage.access_key_id || '', storage.secret_access_key || '', localJobPrefix(job_id));
    if (history.length >= 500) throw new Error('Histórico extenso: exclusão interrompida para não deixar cópias legadas órfãs');
    const keys = [...new Set([...objects, ...history.map(item => item.backup_file_path).filter(Boolean)])];
    for (const key of keys) {
      await s3DeleteObject(
        storage.endpoint || '', storage.region || '', storage.bucket || '',
        storage.access_key_id || '', storage.secret_access_key || '', key
      );
    }

    for (const item of history) await base44.asServiceRole.entities.BackupHistory.delete(item.id);
    const tasks = await base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job_id }, '-created_date', 500).catch(() => []);
    for (const task of tasks) await base44.asServiceRole.entities.AssetTask.delete(task.id).catch(() => {});
    await base44.asServiceRole.entities.BackupJob.delete(job_id);
    return Response.json({ success: true, deleted: true, objects_deleted: keys.length }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: String(error.message || error) }, { status: 200 });
  }
}

