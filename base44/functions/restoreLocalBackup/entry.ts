import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { s3DownloadRange } from '../../shared/s3Crypto.ts';
import { localZipRange, decryptLocalZipRange, localZipSize } from '../../shared/localZipRanges.ts';

Deno.serve(async req => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({success:false,error:'Não autorizado'}, {status:401});
    if (user.role !== 'admin') return Response.json({success:false,error:'Apenas administradores podem restaurar backups'}, {status:403});
    const body = await req.json();
    if (!body.history_id || !['metadata','range'].includes(body.action)) throw new Error('Cópia e ação obrigatórias');
    const history = await base44.asServiceRole.entities.BackupHistory.get(body.history_id);
    if (history.status !== 'success' || history.run_type === 'restore' || !history.backup_file_path || !history.backup_job_id)
      throw new Error('Esta cópia não está concluída ou não possui arquivo de backup');
    const [job,storage] = await Promise.all([
      base44.asServiceRole.entities.BackupJob.get(history.backup_job_id),
      base44.asServiceRole.entities.StorageConnection.get(history.storage_connection_id)
    ]);
    if (!job || !storage || !['s3_compatible','tecin_managed'].includes(storage.storage_type))
      throw new Error('Storage indisponível para restauração pelo navegador');
    const encrypted = history.backup_file_path.endsWith('.enc');
    if (encrypted && (!body.password || body.password !== job.encryption_password)) throw new Error('Senha de descriptografia incorreta');
    // Never accept object keys, credentials or endpoints from the browser.
    const read = (start,end,etag) => s3DownloadRange(storage.endpoint,storage.region,storage.bucket,storage.access_key_id,storage.secret_access_key,history.backup_file_path,start,end,etag);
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
    const parts = [];
    for (let i=0;i<bytes.length;i+=32768) parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)));
    return Response.json({success:true,content_base64:btoa(parts.join('')),etag:result.etag}, noCache);
  } catch (error) {
    return Response.json({success:false,error:error.message}, {status:200,headers:{'Cache-Control':'no-store'}});
  }
});
