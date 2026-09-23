import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,createCipheriv,randomBytes} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const read = path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const clean = path=>read(path).replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'');
const chunks=await import('data:text/javascript;base64,'+Buffer.from(read('base44/shared/saasRestoreChunks.ts')).toString('base64'));
const inspect=new Function('createHash','restoreRange','decodeRestoreRange','s3DownloadRange',clean('base44/shared/backupSample.ts')+'\nreturn inspectBackupSample;')(createHash,chunks.restoreRange,chunks.decodeRestoreRange,()=>{throw new Error('no live access')});

test('sample checker decodes encrypted gzip and hashes exactly the stored bytes',async()=>{
 const original=randomBytes(5*1024*1024),gz=gzipSync(original),iv=randomBytes(16),password='test';
 const cipher=createCipheriv('aes-256-cbc',createHash('sha256').update(password).digest(),iv);
 const stored=Buffer.concat([iv,cipher.update(gz),cipher.final()]);
 const result=await inspect({}, {encryption_enabled:true,encryption_password:password},'file.gz.enc',async(_a,_b,_c,_d,_e,_f,start,end,etag)=>{
  if(start)assert.equal(etag,'v1');
  return {bytes:stored.subarray(start,end+1),total:stored.length,etag:'v1'};
 });
 assert.equal(result.stored_sha256,createHash('sha256').update(stored).digest('hex'));
 assert.equal(result.decoded_sha256,createHash('sha256').update(original).digest('hex'));
 assert.equal(result.decoded_bytes,original.length);
});
test('sample checker rejects objects beyond bounded sample size',async()=>{
 await assert.rejects(()=>inspect({}, {}, 'file',async()=>({bytes:Buffer.from('a'),total:20*1024*1024,etag:'v1'})),/limite/);
});
function drFixture({role='admin',enabled=true,missing=false,mismatch=false,empty=false}={}) {
 const updates=[],audits=[],reads=[];
 const source={id:'source',client_id:'client',provider:'onedrive',tenant_id:'tenant',dr_replication_enabled:enabled,destination_storage_id:'primary',secondary_storage_connection_id:'secondary'};
 const entities={
  SaaSSource:{filter:async()=>empty?[]:[source],update:async(id,data)=>updates.push(data)},
  Client:{get:async()=>({id:'client'})},
  StorageConnection:{get:async id=>({id,client_id:'client',storage_type:'s3_compatible',endpoint:id})},
  BackupHistory:{filter:async()=>[{backup_file_path:'saas/onedrive/tenant/2026-09-23/'}]},
  AuditLog:{create:async data=>audits.push(data)}
 };
 let handler;
 const Deno={serve:fn=>{handler=fn}};
 new Function('Deno','createClientFromRequest','s3ListKeysWithSizes','inspectBackupSample','MAX_SAMPLE_BYTES',clean('base44/functions/testDisasterRecovery/entry.ts'))(
  Deno,()=>({auth:{me:async()=>role?{role,email:'test@test.invalid'}:null},asServiceRole:{entities},integrations:{Core:{SendEmail:async()=>{}}}}),
  async endpoint=>missing && endpoint==='secondary'?[]:[{key:'saas/onedrive/tenant/2026-09-23/file',size:3}],
  async storage=>{reads.push(storage.id);return {stored_sha256:mismatch && storage.id==='secondary'?'bad':'same',decoded_sha256:'same'}},16*1024*1024);
 return {handler,updates,audits,reads};
}
const req=()=>new Request('https://test.invalid',{method:'POST',body:'{}'});
test('DR checks secondary content, not just primary, and identifies sample scope',async()=>{
 const f=drFixture();const data=await (await f.handler(req())).json();
 assert.equal(data.success,true);assert.deepEqual(f.reads,['primary','secondary']);assert.equal(data.scope,'secondary_sample');
});
test('missing replica and divergent contents cannot produce successful DR',async()=>{
 for(const options of [{missing:true},{mismatch:true},{enabled:false}]) {
  const f=drFixture(options);const data=await (await f.handler(req())).json();
  assert.equal(data.success,false);assert.equal(data.failed,1);assert.equal(f.updates.at(-1).last_dr_test_status,'failed');
 }
});
test('DR denies nonadmin calls and does not report zero tests as success',async()=>{
 const f=drFixture({role:'tecnico'});assert.equal((await f.handler(req())).status,403);assert.equal(f.reads.length,0);
 const empty=drFixture({empty:true});assert.equal((await (await empty.handler(req())).json()).success,false);
});

function uploadHelpers(overrides={}) {
 const names=['s3Upload','s3Download','encryptData','decryptData','s3UploadEncryptedMultipart','s3MultipartInitiate','s3PartUpload','s3MultipartComplete','s3MultipartAbort','bufToHex','graphDownloadRange'];
 const deps=Object.fromEntries(names.map(n=>[n,async()=>{throw new Error('unexpected dependency '+n)}]));
 Object.assign(deps,overrides);
 return new Function(...names,clean('base44/shared/saasUpload.ts')+'\nreturn {uploadWithOptionalEncryption,saveManifest,uploadLargeFileResumable};')(...names.map(n=>deps[n]));
}
test('small uploads and manifests propagate secondary failures',async()=>{
 const helpers=uploadHelpers({s3Upload:async endpoint=>{if(endpoint==='secondary')throw new Error('replica down');return true;}});
 const primary={endpoint:'primary'},secondary={endpoint:'secondary'},source={dr_replication_enabled:true};
 await assert.rejects(()=>helpers.uploadWithOptionalEncryption(primary,'key',new Uint8Array([1]),source,secondary),/replica down/);
 await assert.rejects(()=>helpers.saveManifest(primary,source,secondary,'manifest',{}),/replica down/);
 await assert.rejects(()=>helpers.uploadWithOptionalEncryption(primary,'key',new Uint8Array([1]),source,null),/indisponível/);
});
test('resumable completion preserves checkpoint when primary fails after secondary succeeds',async()=>{
 const state={id:'transfer',next_offset:16,part_count:1,etags:['p'],secondary_etags:['s'],secondary_upload_id:'secondary-upload',secondary_storage_id:'secondary',upload_id:'primary-upload',object_key:'key',fail_count:0};
 const calls=[],deleted=[];let primaryAttempts=0;
 const e={update:async(id,data)=>Object.assign(state,data),delete:async id=>deleted.push(id)};
 const helpers=uploadHelpers({s3MultipartComplete:async endpoint=>{
  calls.push(endpoint);if(endpoint==='primary' && primaryAttempts++===0)throw new Error('retry primary');
 }});
 const args=[{asServiceRole:{entities:{SaaSLargeTransfer:e}}},{id:'primary',endpoint:'primary'},'test','drive','item','file',16,'key',{id:'source',dr_replication_enabled:true},{id:'secondary',endpoint:'secondary'},null,state];
 await assert.rejects(()=>helpers.uploadLargeFileResumable(...args),/retry primary/);
 assert.equal(state.secondary_completed,true);assert.equal(deleted.length,0);
 assert.equal(await helpers.uploadLargeFileResumable(...args),true);
 assert.deepEqual(calls,['secondary','primary','primary']);assert.deepEqual(deleted,['transfer']);
});
test('failed secondary part does not advance upload checkpoint',async()=>{
 const state={id:'transfer',next_offset:0,part_count:0,etags:[],secondary_etags:[],secondary_upload_id:'s',secondary_storage_id:'secondary',upload_id:'p',object_key:'key',fail_count:0};
 const helpers=uploadHelpers({graphDownloadRange:async()=>new Uint8Array([1,2,3]),s3PartUpload:async endpoint=>{if(endpoint==='secondary')throw new Error('part failed');return 'p';}});
 const base={asServiceRole:{entities:{SaaSLargeTransfer:{update:async(id,data)=>Object.assign(state,data)}}}};
 await assert.rejects(()=>helpers.uploadLargeFileResumable(base,{endpoint:'primary'},'test','drive','item','file',3,'key',{dr_replication_enabled:true},{id:'secondary',endpoint:'secondary'},null,state),/part failed/);
 assert.equal(state.next_offset,0);assert.deepEqual(state.etags,[]);
});
