import { createHash } from 'node:crypto';
import { s3DownloadRange } from './s3Crypto.ts';
import { restoreRange, decodeRestoreRange } from './saasRestoreChunks.ts';

export const MAX_SAMPLE_BYTES = 16 * 1024 * 1024;
export const MAX_SAMPLE_OUTPUT_BYTES = 64 * 1024 * 1024;
export const RANGE_SAMPLE_BYTES = 4 * 1024 * 1024;

// Quando todos os objetos são maiores que o limite de verificação completa,
// ainda validamos uma faixa real no storage. s3DownloadRange exige 206,
// Content-Range consistente e ETag estável, portanto um resultado positivo
// comprova leitura e integridade de transporte sem carregar GBs no worker.
export async function inspectStoredRangeSample(storage,key,readRange=s3DownloadRange) {
  const part=await readRange(
    storage.endpoint,storage.region,storage.bucket,
    storage.access_key_id,storage.secret_access_key,
    key,0,RANGE_SAMPLE_BYTES-1,undefined
  );
  if(!part.bytes?.byteLength)throw new Error('Storage devolveu uma amostra vazia');
  const hash=createHash('sha256').update(part.bytes).digest('hex');
  return {
    stored_sha256:hash,
    stored_bytes:Number(part.total || 0),
    sampled_bytes:part.bytes.byteLength,
    sample_scope:'stored_range'
  };
}

// Verifica UM objeto completo em blocos. Não representa teste integral de DR.
export async function inspectBackupSample(storage,source,key,readRange=s3DownloadRange) {
  const encrypted=key.endsWith('.enc');
  if(encrypted && (!source.encryption_enabled || !source.encryption_password))throw new Error('Chave de criptografia indisponível');
  const encodedHash=createHash('sha256'),decodedHash=createHash('sha256');
  let offset=0,etag,total=0,complete=false,stopped=false;
  const stream=new ReadableStream({
    async pull(controller) {
      try {
        const range=restoreRange(offset,encrypted);
        const part=await readRange(storage.endpoint,storage.region,storage.bucket,storage.access_key_id,storage.secret_access_key,key,range.start,range.end,etag);
        if(stopped)return;
        if(part.total>MAX_SAMPLE_BYTES)throw new Error('Objeto excede limite da verificação amostral');
        if(etag && part.etag!==etag)throw new Error('Objeto alterado durante a verificação');
        total=part.total;etag=part.etag;
        encodedHash.update(offset && encrypted ? part.bytes.subarray(16) : part.bytes);
        const decoded=decodeRestoreRange(part.bytes,{offset,total,encrypted,password:source.encryption_password});
        offset=decoded.next_offset;
        controller.enqueue(decoded.bytes);
        if(decoded.eof){complete=true;controller.close();}
      } catch(error){controller.error(error);}
    },
    cancel(){stopped=true;}
  },{highWaterMark:0});
  const output=key.replace(/\.enc$/,'').endsWith('.gz') ? stream.pipeThrough(new DecompressionStream('gzip')) : stream;
  const reader=output.getReader();
  let decodedBytes=0;
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done)break;
      decodedBytes+=value.byteLength;
      if(decodedBytes>MAX_SAMPLE_OUTPUT_BYTES)throw new Error('Amostra descompactada excede o limite de segurança');
      decodedHash.update(value);
    }
  } catch(error){await reader.cancel().catch(()=>{});throw error;}
  if(!complete)throw new Error('Amostra incompleta');
  return {stored_sha256:encodedHash.digest('hex'),decoded_sha256:decodedHash.digest('hex'),stored_bytes:total,decoded_bytes:decodedBytes};
}

