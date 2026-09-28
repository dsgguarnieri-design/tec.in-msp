import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { s3MultipartAbort } from "../../shared/s3Crypto.ts";

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Apenas administradores podem cancelar backups' }, { status: user ? 403 : 401 });
    }

    const { source_id: sourceId } = await req.json().catch(() => ({}));
    if (!sourceId) {
      return Response.json({ success: false, error: 'source_id obrigatório' }, { status: 200 });
    }

    const source = await base44.asServiceRole.entities.SaaSSource.get(sourceId).catch(() => null);
    if (!source) {
      return Response.json({ success: false, error: 'Fonte SaaS não encontrada' }, { status: 200 });
    }

    const requestedAt = new Date().toISOString();
    await base44.asServiceRole.entities.SaaSSource.update(source.id, {
      cancel_requested_at: requestedAt,
      cancel_requested_by: user.email || 'admin',
      last_backup_status: 'cancelled',
      last_error: ''
    });

    const histories = await base44.asServiceRole.entities.BackupHistory
      .filter({ backup_job_id: source.id, status: 'running' }, '-started_at', 20).catch(() => []);
    await Promise.all(histories.map(h => base44.asServiceRole.entities.BackupHistory.update(h.id, {
      status: 'cancelled',
      completed_at: requestedAt,
      error_message: 'Cancelado pelo usuário'
    }).catch(() => {})));

    const transfers = await base44.asServiceRole.entities.SaaSLargeTransfer
      .filter({ source_id: source.id, status: 'pending' }, '-created_date', 100).catch(() => []);
    const storageCache = new Map();
    const getStorage = async (id) => {
      if (!id) return null;
      if (!storageCache.has(id)) {
        storageCache.set(id, await base44.asServiceRole.entities.StorageConnection.get(id).catch(() => null));
      }
      return storageCache.get(id);
    };

    let uploadsAborted = 0;
    for (const transfer of transfers) {
      const primary = await getStorage(transfer.storage_id || source.destination_storage_id);
      if (primary?.storage_type === 's3_compatible' && transfer.upload_id && transfer.object_key) {
        await s3MultipartAbort(primary.endpoint, primary.region, primary.bucket,
          primary.access_key_id, primary.secret_access_key, transfer.object_key, transfer.upload_id).catch(() => {});
        uploadsAborted++;
      }
      const secondary = await getStorage(transfer.secondary_storage_id || source.secondary_storage_connection_id);
      if (secondary?.storage_type === 's3_compatible' && transfer.secondary_upload_id && transfer.object_key) {
        await s3MultipartAbort(secondary.endpoint, secondary.region, secondary.bucket,
          secondary.access_key_id, secondary.secret_access_key, transfer.object_key, transfer.secondary_upload_id).catch(() => {});
      }
      await base44.asServiceRole.entities.SaaSLargeTransfer.update(transfer.id, {
        status: 'cancelled',
        last_error: 'Cancelado pelo usuário'
      }).catch(() => {});
    }

    await base44.asServiceRole.entities.AuditLog.create({
      action: 'saas_backup_cancelled',
      entity_type: 'SaaSSource',
      entity_id: source.id,
      client_id: source.client_id,
      description: `Backup SaaS cancelado pelo usuário: ${source.display_name || source.provider}`,
      user_email: user.email || 'admin',
      user_role: user.role || 'admin',
      metadata: {
        histories_cancelled: histories.length,
        transfers_cancelled: transfers.length,
        uploads_aborted: uploadsAborted
      }
    }).catch(() => {});

    return Response.json({
      success: true,
      cancelled: true,
      histories_cancelled: histories.length,
      transfers_cancelled: transfers.length,
      uploads_aborted: uploadsAborted
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
