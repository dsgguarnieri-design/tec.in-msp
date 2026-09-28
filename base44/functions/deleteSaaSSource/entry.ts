import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import {
  s3DeleteObject,
  s3ListKeys,
  s3ListObjectVersions,
  s3MultipartAbort
} from "../../shared/s3Crypto.ts";

const DELETE_CONCURRENCY = 30;
const DELETE_BATCH_SIZE = 750;

function safeSegment(value) {
  return String(value || '').replace(/[^a-zA-Z0-9@._-]/g, '_').slice(0, 120) || 'legacy';
}

function storageArgs(storage) {
  if (!storage || storage.storage_type !== 's3_compatible') {
    throw new Error('Storage S3/Wasabi da fonte não encontrado');
  }
  if (!storage.access_key_id || !storage.secret_access_key) {
    throw new Error('Credenciais do storage indisponíveis para excluir os backups');
  }
  return [
    storage.endpoint || '',
    storage.region || '',
    storage.bucket || '',
    storage.access_key_id || '',
    storage.secret_access_key || ''
  ];
}

async function listTargetsBatch(storage, prefix) {
  const args = storageArgs(storage);
  // Uma única página por chamada mantém a função abaixo do limite da
  // plataforma. O frontend chama novamente até o prefixo ficar vazio.
  const versions = await s3ListObjectVersions(...args, prefix, DELETE_BATCH_SIZE);
  if (versions.length > 0) return versions;
  const keys = await s3ListKeys(...args, prefix, DELETE_BATCH_SIZE, DELETE_BATCH_SIZE);
  return keys.map(key => ({ key, version_id: null }));
}

async function deletePrefixBatch(storage, prefix) {
  const args = storageArgs(storage);
  const targets = await listTargetsBatch(storage, prefix);
  for (let i = 0; i < targets.length; i += DELETE_CONCURRENCY) {
    const batch = targets.slice(i, i + DELETE_CONCURRENCY);
    await Promise.all(batch.map(item =>
      s3DeleteObject(...args, item.key, item.version_id)
    ));
  }
  return targets.length;
}

export default async function(req) {
  let base44 = null;
  let source = null;
  try {
    base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Apenas administradores podem remover fontes SaaS' }, { status: user ? 403 : 401 });
    }

    const body = await req.json().catch(() => ({}));
    const sourceId = body?.source_id;
    if (!sourceId || body?.delete_storage_data !== true) {
      return Response.json({
        success: false,
        error: 'Confirme a exclusão definitiva da fonte e dos dados no storage'
      }, { status: 200 });
    }

    source = await base44.asServiceRole.entities.SaaSSource.get(sourceId).catch(() => null);
    if (!source) {
      return Response.json({ success: true, source_deleted: false, already_deleted: true }, { status: 200 });
    }
    if (!source.provider || !source.tenant_id) {
      return Response.json({ success: false, error: 'Fonte sem provedor/tenant; exclusão segura do storage não é possível' }, { status: 200 });
    }

    const running = await base44.asServiceRole.entities.BackupHistory
      .filter({ backup_job_id: source.id, status: 'running' }, '-started_at', 20).catch(() => []);
    if (source.last_backup_status === 'running' || running.length > 0) {
      return Response.json({
        success: false,
        requires_cancel: true,
        error: 'Cancele o backup em andamento e aguarde o status “cancelado” antes de excluir a fonte'
      }, { status: 200 });
    }
    const cancelRequestedAt = new Date(source.cancel_requested_at || 0).getTime();
    const cancelConfirmedAt = new Date(source.cancel_confirmed_at || 0).getTime();
    const cancellationMayStillBeRunning = cancelRequestedAt > 0 && cancelConfirmedAt < cancelRequestedAt &&
      Date.now() - cancelRequestedAt < 6 * 60 * 1000;
    if (cancellationMayStillBeRunning) {
      return Response.json({
        success: false,
        cancellation_pending: true,
        error: 'Cancelamento ainda sendo finalizado. Aguarde alguns segundos antes de excluir os dados do storage.'
      }, { status: 200 });
    }

    // O layout legado usa provider+tenant como raiz. Se duas fontes dividirem
    // essa raiz, apagar tudo removeria dados da fonte vizinha; falha fechada.
    const sameRoot = await base44.asServiceRole.entities.SaaSSource
      .filter({ provider: source.provider, tenant_id: source.tenant_id }, '-created_date', 50).catch(() => []);
    const siblings = sameRoot.filter(item => item.id !== source.id);
    if (siblings.length > 0) {
      return Response.json({
        success: false,
        error: 'Outra fonte usa o mesmo provedor e tenant no storage. Separe/migre essa fonte antes da exclusão para evitar apagar backups compartilhados.'
      }, { status: 200 });
    }

    const primary = await base44.asServiceRole.entities.StorageConnection
      .get(source.destination_storage_id).catch(() => null);
    if (!primary) {
      return Response.json({ success: false, error: 'Storage primário não encontrado; a fonte foi preservada' }, { status: 200 });
    }
    let secondary = null;
    if (source.dr_replication_enabled && source.secondary_storage_connection_id) {
      secondary = await base44.asServiceRole.entities.StorageConnection
        .get(source.secondary_storage_connection_id).catch(() => null);
      if (!secondary) {
        return Response.json({ success: false, error: 'Storage de DR não encontrado; a fonte foi preservada' }, { status: 200 });
      }
    }

    // Interrompe qualquer multipart residual antes de apagar os objetos.
    const transfers = await base44.asServiceRole.entities.SaaSLargeTransfer
      .filter({ source_id: source.id }, '-created_date', 200).catch(() => []);
    for (const transfer of transfers) {
      if (transfer.upload_id && transfer.object_key) {
        await s3MultipartAbort(...storageArgs(primary), transfer.object_key, transfer.upload_id).catch(() => {});
      }
      if (secondary && transfer.secondary_upload_id && transfer.object_key) {
        await s3MultipartAbort(...storageArgs(secondary), transfer.object_key, transfer.secondary_upload_id).catch(() => {});
      }
    }

    const rootPrefix = `saas/${source.provider}/${source.tenant_id}/`;
    const deletedBefore = Number(source.deletion_deleted_objects || 0);
    const startedAt = source.deletion_started_at || new Date().toISOString();
    await base44.asServiceRole.entities.SaaSSource.update(source.id, {
      deletion_status: 'deleting',
      deletion_started_at: startedAt,
      deletion_stage: 'storage_primary',
      last_error: ''
    }).catch(() => {});

    // A exclusão é retomável. Cada chamada remove no máximo um lote para não
    // ultrapassar o limite da função em fontes com dezenas de milhares de itens.
    const primaryDeleted = await deletePrefixBatch(primary, rootPrefix);
    if (primaryDeleted > 0) {
      const deletedTotal = deletedBefore + primaryDeleted;
      await base44.asServiceRole.entities.SaaSSource.update(source.id, {
        deletion_status: 'deleting',
        deletion_stage: 'storage_primary',
        deletion_deleted_objects: deletedTotal
      });
      console.log('[delete] lote primário:', primaryDeleted, '| total:', deletedTotal, '| fonte:', source.id);
      return Response.json({
        success: true,
        in_progress: true,
        stage: 'storage_primary',
        deleted_this_batch: primaryDeleted,
        deleted_total: deletedTotal
      }, { status: 200 });
    }

    const secondaryDeleted = secondary ? await deletePrefixBatch(secondary, rootPrefix) : 0;
    if (secondaryDeleted > 0) {
      const deletedTotal = deletedBefore + secondaryDeleted;
      await base44.asServiceRole.entities.SaaSSource.update(source.id, {
        deletion_status: 'deleting',
        deletion_stage: 'storage_dr',
        deletion_deleted_objects: deletedTotal
      });
      console.log('[delete] lote DR:', secondaryDeleted, '| total:', deletedTotal, '| fonte:', source.id);
      return Response.json({
        success: true,
        in_progress: true,
        stage: 'storage_dr',
        deleted_this_batch: secondaryDeleted,
        deleted_total: deletedTotal
      }, { status: 200 });
    }
    const deletedTotal = deletedBefore;

    // Metadados só desaparecem depois que Wasabi/DR confirmam prefixo vazio.
    const tasks = await base44.asServiceRole.entities.SaaSBackupTask
      .filter({ source_id: source.id }, '-created_date', 200).catch(() => []);
    const histories = await base44.asServiceRole.entities.BackupHistory
      .filter({ backup_job_id: source.id }, '-started_at', 500).catch(() => []);

    await Promise.all(transfers.map(item => base44.asServiceRole.entities.SaaSLargeTransfer.delete(item.id).catch(() => {})));
    await Promise.all(tasks.map(item => base44.asServiceRole.entities.SaaSBackupTask.delete(item.id).catch(() => {})));
    await Promise.all(histories.map(item => base44.asServiceRole.entities.BackupHistory.delete(item.id).catch(() => {})));
    await base44.asServiceRole.entities.SaaSSource.delete(source.id);

    await base44.asServiceRole.entities.AuditLog.create({
      action: 'saas_source_deleted',
      entity_type: 'SaaSSource',
      entity_id: source.id,
      client_id: source.client_id || '',
      description: `Fonte SaaS e backups removidos definitivamente do storage: ${source.display_name || source.provider}`,
      user_email: user.email || 'admin',
      user_role: user.role || 'admin',
      metadata: {
        objects_deleted: deletedTotal,
        routines_removed: tasks.length,
        histories_removed: histories.length,
        transfers_removed: transfers.length,
        storage_prefix: rootPrefix
      }
    }).catch(() => {});

    return Response.json({
      success: true,
      source_deleted: true,
      storage_data_deleted: true,
      deleted_total: deletedTotal,
      routines_removed: tasks.length,
      histories_removed: histories.length,
      transfers_removed: transfers.length
    }, { status: 200 });
  } catch (error) {
    if (base44 && source?.id) {
      await base44.asServiceRole.entities.SaaSSource.update(source.id, {
        deletion_status: 'failed',
        last_error: `Exclusão no storage: ${String(error.message || error).slice(0, 420)}`
      }).catch(() => {});
    }
    console.error('[delete] falhou:', source?.id || 'sem-fonte', error.message || error);
    return Response.json({
      success: false,
      error: `A exclusão no storage falhou; a fonte foi preservada. ${error.message}`
    }, { status: 200 });
  }
}
