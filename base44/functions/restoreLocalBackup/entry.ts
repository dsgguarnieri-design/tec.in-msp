import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { s3DownloadRange } from '../../shared/s3Crypto.ts';
import { readLocalManifest } from '../../shared/localSnapshots.ts';
import { localZipRange, decryptLocalZipRange, localZipSize } from '../../shared/localZipRanges.ts';

const restoreContexts = new Map();
async function loadRestoreContext(entities, historyId) {
  const now = Date.now();
  for (const [key,item] of restoreContexts) if (item.expires <= now) restoreContexts.delete(key);
  const cached = restoreContexts.get(historyId);
  if (cached) return cached.promise;
  if (restoreContexts.size >= 32) restoreContexts.delete(restoreContexts.keys().next().value);
  const promise = (async () => {
    const history = await entities.BackupHistory.get(historyId);
    if (history.status !== 'success' || history.run_type === 'restore' || !history.backup_file_path || !history.backup_job_id)
      throw new Error('Esta cópia não está concluída ou não possui arquivo de backup');
    const [job,storage] = await Promise.all([
      entities.BackupJob.get(history.backup_job_id),
      entities.StorageConnection.get(history.storage_connection_id)
    ]);
    if (!job || !storage || !['s3_compatible','tecin_managed'].includes(storage.storage_type))
      throw new Error('Storage indisponível para restauração pelo navegador');
    const manifest = history.backup_file_path.endsWith('.json') ? await readLocalManifest(storage,history.backup_file_path,job.id) : null;
    return {history,job,storage,manifest};
  })();
  restoreContexts.set(historyId,{promise,expires:now+15000});
  try { return await promise; } catch(error) { restoreContexts.delete(historyId); throw error; }
}

Deno.serve(async req => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({success:false,error:'Não autorizado'}, {status:401});
    if (user.role !== 'admin') return Response.json({success:false,error:'Apenas administradores podem restaurar backups'}, {status:403});
    const body = await req.json();
    if (!body.history_id || !['metadata','range','range_binary'].includes(body.action)) throw new Error('Cópia e ação obrigatórias');
    const {history,job,storage,manifest} = await loadRestoreContext(base44.asServiceRole.entities,body.history_id);
    let objectKey = history.backup_file_path;
    if (manifest) {
      if (job.encryption_enabled && (!body.password || body.password !== job.encryption_password)) throw new Error('Senha de descriptografia incorreta');
      if (!body.object_key && body.action === 'metadata') return Response.json({success:true,format:manifest.format,files:manifest.files,source_paths:job.source_paths || []},{headers:{'Cache-Control':'no-store'}});
      if (!manifest.files.some(file=>file.object_key===body.object_key)) throw new Error('Arquivo não pertence a esta cópia');
      objectKey = body.object_key;
    } else if (body.object_key) throw new Error('Objeto inválido para esta cópia');
    const encrypted = objectKey.endsWith('.enc');
    if (encrypted && (!body.password || body.password !== job.encryption_password)) throw new Error('Senha de descriptografia incorreta');
    // Only catalog-owned keys are accepted; credentials/endpoints remain server-side.
    const read = (start,end,etag) => s3DownloadRange(storage.endpoint,storage.region,storage.bucket,storage.access_key_id,storage.secret_access_key,objectKey,start,end,etag);
    const noCache = {headers:{'Cache-Control':'no-store'}};
    if (body.action === 'metadata') {
      const first = await read(0,31,undefined);
      let size = first.total;
      if (encrypted) {
        const tail = await read(first.total - 32,first.total - 1,first.etag);
        size = localZipSize(tail.bytes,first.total,body.password);
      }
      const signature = encrypted ? decryptLocalZipRange(first.bytes,0,4,body.password) : first.bytes.subarray(0,4);
      if (signature[0] !== 0x50 || signature[1] !== 0x4b) throw new Error('Formato de backup não suportado');
      return Response.json({success:true,size,etag:first.etag}, noCache);
    }
    if (typeof body.etag !== 'string' || !body.etag || body.etag.length > 256) throw new Error('Identificador da versão obrigatório');
    const range = localZipRange(body.offset,body.length,encrypted);
    const result = await read(range.start,range.end,body.etag);
    const bytes = encrypted ? decryptLocalZipRange(result.bytes,body.offset,body.length,body.password) : result.bytes;
    if (bytes.length !== body.length) throw new Error('Download incompleto');
    if (body.action === 'range_binary') return new Response(new Uint8Array(bytes), {
      headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Backup-Etag':result.etag,'Access-Control-Expose-Headers':'X-Backup-Etag'}
    });
    const parts = [];
    for (let i=0;i<bytes.length;i+=32768) parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)));
    return Response.json({success:true,content_base64:btoa(parts.join('')),etag:result.etag}, noCache);
  } catch (error) {
    const limited = error.status === 429 || error.response?.status === 429 || /rate limit|too many requests|429/i.test(error.message || '');
    return Response.json({success:false,error:error.message}, {status:limited ? 429 : 200,headers:{'Cache-Control':'no-store',...(limited ? {'Retry-After':'3'} : {})}});
  }
});
