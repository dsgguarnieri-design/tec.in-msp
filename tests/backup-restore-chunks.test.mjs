import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCipheriv,createHash,randomBytes} from 'node:crypto';
const moduleFrom = async path => import('data:text/javascript;base64,'+Buffer.from(readFileSync(new URL(path,import.meta.url),'utf8')).toString('base64'));
const {RESTORE_CHUNK_BYTES:N,restoreRange,decodeRestoreRange} = await moduleFrom('../base44/shared/saasRestoreChunks.ts');
const {s3DownloadRange} = await moduleFrom('../base44/shared/s3Crypto.ts');
const password='synthetic-test-key';
for(const size of [0,1,15,16,N-16,N,N+1,N*3+17]) {
 test('legacy AES-CBC reconstruction: '+size+' bytes',()=>{
  const original=randomBytes(size),iv=randomBytes(16);
  const cipher=createCipheriv('aes-256-cbc',createHash('sha256').update(password).digest(),iv);
  const object=Buffer.concat([iv,cipher.update(original),cipher.final()]);
  const chunks=[];let offset=0;
  while(true) {
   const r=restoreRange(offset,true);
   const part=decodeRestoreRange(object.subarray(r.start,Math.min(r.end+1,object.length)),{offset,total:object.length,encrypted:true,password});
   chunks.push(part.bytes);
   if(part.eof)break;
   assert.ok(part.next_offset>offset);offset=part.next_offset;
  }
  assert.deepEqual(Buffer.concat(chunks),original);
 });
}
test('unencrypted multi-block reconstruction',()=>{
 const object=randomBytes(N+7);const parts=[];let offset=0;
 while(true) {const r=restoreRange(offset,false);const part=decodeRestoreRange(object.subarray(r.start,r.end+1),{offset,total:object.length,encrypted:false});parts.push(part.bytes);if(part.eof)break;offset=part.next_offset;}
 assert.deepEqual(Buffer.concat(parts),object);
});
test('invalid ranges and incomplete ciphertext are rejected',()=>{
 for(const offset of [-1,1,NaN,Infinity,'0']) assert.throws(()=>restoreRange(offset,true));
 assert.throws(()=>decodeRestoreRange(new Uint8Array(33),{offset:0,total:33,encrypted:true,password}));
 assert.throws(()=>decodeRestoreRange(new Uint8Array(48),{offset:0,total:N+32,encrypted:true,password}));
});
test('S3 rejects full-object responses, changed versions, oversized and truncated ranges',async()=>{
 const previous=globalThis.fetch;
 const run=()=>s3DownloadRange('s3.example.com','us-east-1','test','test','test','file',0,3,'"v1"');
 try {
  globalThis.fetch=async()=>new Response('abcd',{status:200,headers:{ETag:'"v1"'}});
  await assert.rejects(run,/intervalo/);
  globalThis.fetch=async()=>new Response('abcd',{status:206,headers:{ETag:'"v2"','Content-Range':'bytes 0-3/4'}});
  await assert.rejects(run,/intervalo/);
  globalThis.fetch=async()=>new Response('abcde',{status:206,headers:{ETag:'"v1"','Content-Range':'bytes 0-3/4'}});
  await assert.rejects(run,/excedeu/);
  globalThis.fetch=async()=>new Response('abc',{status:206,headers:{ETag:'"v1"','Content-Range':'bytes 0-3/4'}});
  await assert.rejects(run,/incompleto/);
  globalThis.fetch=async(_url,options)=>{
   assert.equal(options.headers['If-Match'],'"v1"');assert.equal(options.headers.Range,'bytes=0-3');
   return new Response('abcd',{status:206,headers:{ETag:'"v1"','Content-Range':'bytes 0-3/4'}});
  };
  const result=await run();assert.equal(Buffer.from(result.bytes).toString(),'abcd');
 } finally {globalThis.fetch=previous;}
});
