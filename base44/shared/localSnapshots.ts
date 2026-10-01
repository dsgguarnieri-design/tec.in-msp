import { s3DownloadRange } from './s3Crypto.ts';
export const localJobPrefix = jobId => {
 if (!/^[a-zA-Z0-9_-]+$/.test(jobId || '')) throw new Error('Job inválido');
 return 'local-jobs/'+jobId+'/';
};
export function validateLocalManifest(value,jobId) {
 const prefix=localJobPrefix(jobId)+'objects/';
 if(value?.format!=='sentix-local-v2' || value.job_id!==jobId || !Array.isArray(value.files) || !value.files.length || value.files.length>100000)
  throw new Error('Catálogo local inválido');
 const seen=new Set();
 for(const file of value.files) {
  if(typeof file.path!=='string' || !file.path || file.path.length>2048 || /(^|[\\/])\.\.([\\/]|$)/.test(file.path) || /^[\\/]|:/.test(file.path)) throw new Error('Caminho inválido no catálogo');
  const key=file.path.replace(/\\/g,'/').toLowerCase();
  if(seen.has(key))throw new Error('Caminho duplicado no catálogo');
  seen.add(key);
  if(typeof file.object_key!=='string' || !file.object_key.startsWith(prefix) || !/^[a-f0-9]{64}-[a-f0-9]{64}\.(enc|zip)$/.test(file.object_key.slice(prefix.length)))
   throw new Error('Objeto fora do job');
  if(!Number.isSafeInteger(file.size)||file.size<0||!Number.isSafeInteger(file.stored_size)||file.stored_size<22)throw new Error('Tamanho inválido');
 }
 return value;
}
export async function readLocalManifest(storage,key,jobId,download=s3DownloadRange) {
 const prefix=localJobPrefix(jobId)+'snapshots/';
 if(!key.startsWith(prefix)||!key.endsWith('.json')||key.includes('..')) throw new Error('Catálogo fora do job');
 const read=(start,end,etag)=>download(storage.endpoint,storage.region,storage.bucket,storage.access_key_id,storage.secret_access_key,key,start,end,etag);
 const first=await read(0,31);
 if(!Number.isSafeInteger(first.total)||first.total<32||first.total>16*1024*1024)throw new Error('Catálogo excede o limite seguro');
 if(!first.etag || first.bytes.length!==32)throw new Error('Cabeçalho do catálogo incompleto');
 const bytes=new Uint8Array(first.total);bytes.set(first.bytes);
 for(let offset=32;offset<bytes.length;offset+=4*1024*1024-32) {
  const count=Math.min(4*1024*1024-32,bytes.length-offset);
  const part=await read(offset,offset+count-1,first.etag);
  if(part.etag!==first.etag||part.bytes.length!==count)throw new Error('Catálogo mudou durante a leitura');
  bytes.set(part.bytes,offset);
 }
 return validateLocalManifest(JSON.parse(new TextDecoder().decode(bytes)),jobId);
}
export function referencedLocalObjects(manifests) {
 return new Set(manifests.flatMap(manifest=>manifest.files.map(file=>file.object_key)));
}
