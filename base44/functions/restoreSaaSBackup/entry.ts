import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { s3ListCommonPrefixes, s3ListKeysWithSizes, s3Download, decryptData, gunzipData } from "../../shared/s3Crypto.ts";

// Restore de backups SaaS (OneDrive, Exchange, SharePoint, Teams):
// navega pelas copias por data no bucket e devolve o arquivo original
// (descriptografado e descomprimido) para download pelo painel.
const MAX_RESTORE_BYTES = 25 * 1024 * 1024; // limite por arquivo no restore via painel
const MAX_LIST_FILES = 500;                // arquivos retornados por busca (o total vem completo)

function bytesToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Nao autorizado' }, { status: 401 });
    if (user.role !== 'admin') {
      return Response.json({ success: false, error: 'Apenas administradores podem restaurar backups' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const sourceId = body?.source_id;
    const action = body?.action;
    if (!sourceId || !action) {
      return Response.json({ success: false, error: 'source_id e action obrigatorios' }, { status: 200 });
    }

    const source = await base44.entities.SaaSSource.get(sourceId).catch(() => null);
    if (!source) return Response.json({ success: false, error: 'Fonte SaaS nao encontrada' }, { status: 200 });
    const storage = await base44.entities.StorageConnection.get(source.destination_storage_id).catch(() => null);
    if (!storage || storage.storage_type !== 's3_compatible') {
      return Response.json({ success: false, error: 'Storage de destino invalido para restore' }, { status: 200 });
    }
    const s3 = { endpoint: storage.endpoint, region: storage.region, bucket: storage.bucket, ak: storage.access_key_id, sk: storage.secret_access_key };
    // Raiz das copias desta fonte no bucket — todo restore fica restrito a ela
    const root = `saas/${source.provider}/${source.tenant_id}/`;

    if (action === 'dates') {
      const prefixes = await s3ListCommonPrefixes(s3.endpoint, s3.region, s3.bucket, s3.ak, s3.sk, root);
      const dates = prefixes
        .map(p => p.slice(root.length).replace(/\/$/, ''))
        .filter(Boolean)
        .sort()
        .reverse();
      return Response.json({ success: true, dates }, { status: 200 });
    }

    if (action === 'files') {
      const date = String(body?.date || '').replace(/[^0-9\-]/g, '');
      const search = String(body?.search || '').toLowerCase();
      const prefix = root + (date ? date + '/' : '');
      const all = await s3ListKeysWithSizes(s3.endpoint, s3.region, s3.bucket, s3.ak, s3.sk, prefix);
      const files = all
        .filter(f => !f.key.includes('/_manifests/') && !f.key.endsWith('/'))
        .map(f => ({ key: f.key, name: f.key.split('/').pop(), size: f.size }))
        // ".enc" de 32 bytes sao marcadores de pasta vazia (estrutura), nao arquivos
        .filter(f => !(f.name === '.enc' && f.size <= 64))
        .filter(f => !search || f.name.toLowerCase().includes(search));
      return Response.json({
        success: true,
        total: files.length,
        files: files.slice(0, MAX_LIST_FILES),
        truncated: files.length > MAX_LIST_FILES
      }, { status: 200 });
    }

    if (action === 'download') {
      const key = String(body?.object_key || '');
      if (!key.startsWith(root) || key.includes('/_manifests/') || key.includes('..')) {
        return Response.json({ success: false, error: 'Caminho de restauracao invalido' }, { status: 200 });
      }
      const [meta] = (await s3ListKeysWithSizes(s3.endpoint, s3.region, s3.bucket, s3.ak, s3.sk, key))
        .filter(f => f.key === key);
      if (!meta) return Response.json({ success: false, error: 'Arquivo nao encontrado no backup' }, { status: 200 });
      if (meta.size > MAX_RESTORE_BYTES) {
        return Response.json({
          success: false,
          error: `Arquivo de ${(meta.size / 1048576).toFixed(1)} MB excede o limite de 25 MB para restauração pelo painel`
        }, { status: 200 });
      }

      let data = await s3Download(s3.endpoint, s3.region, s3.bucket, s3.ak, s3.sk, key);
      // Remove sufixos de armazenamento: .enc (AES-256) e .gz (gzip)
      let fileName = key.split('/').pop();
      if (fileName.endsWith('.enc')) {
        if (!source.encryption_enabled || !source.encryption_password) {
          throw new Error('Arquivo cifrado sem senha de criptografia configurada na fonte');
        }
        data = await decryptData(data, source.encryption_password);
        fileName = fileName.slice(0, -4);
      }
      if (fileName.endsWith('.gz')) {
        data = await gunzipData(data);
        fileName = fileName.slice(0, -3);
      }

      await base44.entities.AuditLog.create({
        action: 'saas_restore_download',
        entity_type: 'SaaSSource',
        entity_id: source.id,
        client_id: source.client_id,
        description: `Restore de arquivo do backup SaaS: ${fileName} (${source.display_name || source.provider})`,
        user_email: user.email,
        user_role: user.role,
        metadata: { object_key: key, size_bytes: meta.size }
      }).catch(() => {});

      return Response.json({
        success: true,
        file_name: fileName,
        content_base64: bytesToBase64(data)
      }, { status: 200 });
    }

    return Response.json({ success: false, error: 'Acao desconhecida' }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
}