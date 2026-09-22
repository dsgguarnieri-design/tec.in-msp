import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { s3ListObjects, s3Download, decryptData, gunzipData } from "../../shared/s3Crypto.ts";

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Ação de backup restrita a administradores' }, { status: user ? 403 : 401 });
    }
    if (!user) {
      return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
    }

    const body = await req.json().catch(() => ({}));
    const manualSourceId = body?.source_id;

    const filter = manualSourceId
      ? { id: manualSourceId, last_backup_status: 'success' }
      : { last_backup_status: 'success' };
    const sources = await base44.asServiceRole.entities.SaaSSource.filter(filter, '-created_date', 50);

    const results = [];

    for (const source of sources) {
      try {
        const storage = await base44.asServiceRole.entities.StorageConnection
          .get(source.destination_storage_id).catch(() => null);
        if (!storage) throw new Error('Storage de destino nao encontrado');

        const histories = await base44.asServiceRole.entities.BackupHistory
          .filter({ backup_job_id: source.id, status: 'success' }, '-completed_at', 1);
        if (!histories || histories.length === 0) {
          throw new Error('Nenhum backup concluido encontrado para verificacao');
        }
        const lastBackup = histories[0];
        if (!lastBackup.backup_file_path) throw new Error('Caminho do backup nao disponivel no historico');

        const objectKeys = await s3ListObjects(
          storage.endpoint, storage.region, storage.bucket,
          storage.access_key_id, storage.secret_access_key,
          lastBackup.backup_file_path
        );

        if (objectKeys.length === 0) {
          throw new Error('Nenhum arquivo encontrado no storage para este backup');
        }

        const randomKey = objectKeys[Math.floor(Math.random() * objectKeys.length)];

        const fileData = await s3Download(
          storage.endpoint, storage.region, storage.bucket,
          storage.access_key_id, storage.secret_access_key,
          randomKey
        );

        let verified = false;
        let payload = fileData;
        if (randomKey.endsWith('.enc') && source.encryption_enabled && source.encryption_password) {
          try {
            payload = await decryptData(fileData, source.encryption_password);
          } catch (e) {
            throw new Error(`Falha na descriptografia - backup possivelmente corrompido: ${e.message}`);
          }
        }
        // Copias gzipadas (.eml/.json comprimidos antes do S3): a
        // descompressao valida o conteudo de ponta a ponta
        if (randomKey.endsWith('.gz') || randomKey.endsWith('.gz.enc')) {
          try {
            payload = await gunzipData(payload);
          } catch (e) {
            throw new Error(`Falha na descompressao gzip - backup possivelmente corrompido: ${e.message}`);
          }
        }
        verified = payload.byteLength > 0;

        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_verified_at: new Date().toISOString(),
          last_verify_status: verified ? 'success' : 'failed'
        });

        await base44.asServiceRole.entities.AuditLog.create({
          action: 'saas_backup_verified',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Verificacao de integridade SaaS: ${verified ? 'OK' : 'FALHA'} (${randomKey.split('/').pop()})`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { verified, file: randomKey, size_bytes: fileData.byteLength }
        }).catch(() => {});

        results.push({
          source_id: source.id,
          provider: source.provider,
          verified,
          file_checked: randomKey.split('/').pop()
        });
      } catch (error) {
        await base44.asServiceRole.entities.SaaSSource.update(source.id, {
          last_verified_at: new Date().toISOString(),
          last_verify_status: 'failed'
        }).catch(() => {});

        await base44.asServiceRole.entities.AuditLog.create({
          action: 'saas_verify_failed',
          entity_type: 'SaaSSource',
          entity_id: source.id,
          client_id: source.client_id,
          description: `Verificacao de integridade SaaS falhou: ${error.message}`,
          user_email: user.email || 'system',
          user_role: user.role || 'admin',
          metadata: { error: error.message }
        }).catch(() => {});

        results.push({
          source_id: source.id,
          provider: source.provider,
          verified: false,
          error: error.message
        });
      }
    }

    return Response.json({
      success: true,
      verified: results.length,
      results
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});