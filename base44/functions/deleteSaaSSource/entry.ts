import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { s3MultipartAbort } from "../../shared/s3Crypto.ts";

// Exclusão completa de uma fonte SaaS: remove a fonte, suas rotinas de
// backup e cancela transferências grandes em andamento — abortando os
// uploads multipart no storage para não deixar partes órfãs (que
// continuam sendo cobradas pelo bucket) nem registros residuais.
// Idempotente: se a fonte já foi excluída, ainda limpa o que sobrou.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Nao autorizado' }, { status: 401 });
    if (user.role !== 'admin') {
      return Response.json({ success: false, error: 'Apenas administradores podem remover fontes SaaS' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const sourceId = body?.source_id;
    if (!sourceId) {
      return Response.json({ success: false, error: 'source_id obrigatorio' }, { status: 200 });
    }

    // A fonte pode ja ter sido excluida: a limpeza continua mesmo assim
    const source = await base44.asServiceRole.entities.SaaSSource.get(sourceId).catch(() => null);

    // 1. Cancela transferencias grandes pendentes: aborta o multipart no
    //    bucket (primario e secundario DR) e remove o registro de estado
    const transfers = await base44.asServiceRole.entities.SaaSLargeTransfer
      .filter({ source_id: sourceId }, '-created_date', 100).catch(() => []);
    let aborted = 0;
    const storageCache = new Map();
    const getStorage = async (id) => {
      if (!id) return null;
      if (!storageCache.has(id)) {
        storageCache.set(id, await base44.asServiceRole.entities.StorageConnection.get(id).catch(() => null));
      }
      return storageCache.get(id);
    };
    for (const st of transfers) {
      const storage = await getStorage(st.storage_id || source?.destination_storage_id);
      if (storage && storage.storage_type === 's3_compatible' && st.upload_id && st.object_key) {
        await s3MultipartAbort(storage.endpoint, storage.region, storage.bucket,
          storage.access_key_id, storage.secret_access_key, st.object_key, st.upload_id).catch(() => {});
        aborted++;
      }
      const sec = await getStorage(source?.secondary_storage_connection_id);
      if (sec && sec.storage_type === 's3_compatible' && st.secondary_upload_id && st.object_key) {
        await s3MultipartAbort(sec.endpoint, sec.region, sec.bucket,
          sec.access_key_id, sec.secret_access_key, st.object_key, st.secondary_upload_id).catch(() => {});
      }
      await base44.asServiceRole.entities.SaaSLargeTransfer.delete(st.id).catch(() => {});
    }

    // 2. Remove as rotinas de backup da fonte (senao o despachante
    //    agendado continua tentando executar para uma fonte que nao existe)
    const tasks = await base44.asServiceRole.entities.SaaSBackupTask
      .filter({ source_id: sourceId }, '-created_date', 50).catch(() => []);
    for (const t of tasks) {
      await base44.asServiceRole.entities.SaaSBackupTask.delete(t.id).catch(() => {});
    }

    // 3. Remove a propria fonte (ignora se ja foi excluida)
    if (source) {
      await base44.asServiceRole.entities.SaaSSource.delete(source.id).catch(() => {});
    }

    await base44.asServiceRole.entities.AuditLog.create({
      action: 'saas_source_deleted',
      entity_type: 'SaaSSource',
      entity_id: sourceId,
      client_id: source?.client_id || '',
      description: `Fonte SaaS removida: ${source?.display_name || source?.provider || sourceId} — ${transfers.length} transferência(s) cancelada(s), ${tasks.length} rotina(s) removida(s)`,
      user_email: user.email || 'admin',
      user_role: user.role || 'admin',
      metadata: { uploads_aborted: aborted, routines_removed: tasks.length }
    }).catch(() => {});

    return Response.json({
      success: true,
      transfers_cancelled: transfers.length,
      uploads_aborted: aborted,
      routines_removed: tasks.length,
      source_deleted: !!source
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
}