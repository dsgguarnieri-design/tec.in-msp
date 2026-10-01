import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLocalRestoreTransport } from '../src/components/tecin/backup/localRestoreTransport.js';
import { decryptLocalZipRange, localZipRange, localZipSize } from '../base44/shared/localZipRanges.ts';
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('restore transport uses native binary data without Base64 and forwards cancellation',async()=>{
  const controller=new AbortController();
  const bytes=Uint8Array.from([0,1,128,255]);
  let options;
  const transport=createLocalRestoreTransport({fetch:async(path,init)=>{
    assert.equal(path,'/restoreLocalBackup'); options=init;
    return new Response(bytes,{headers:{'Content-Type':'application/octet-stream','X-Backup-Etag':'fixed'}});
  }});
  const result=await transport({action:'range',history_id:'h',offset:0,length:4},{signal:controller.signal});
  assert.deepEqual(result.data.bytes,bytes);assert.equal(result.data.etag,'fixed');
  assert.equal(options.signal,controller.signal);
  assert.equal(JSON.parse(options.body).action,'range_binary');
  assert.equal(Object.hasOwn(result.data,'content_base64'),false);
});
test('binary transport preserves metadata, 429 errors and Retry-After',async()=>{
  const metadata=createLocalRestoreTransport({fetch:async()=>Response.json({success:true,size:20,etag:'fixed'})});
  assert.equal((await metadata({action:'metadata'})).data.size,20);
  const limited=createLocalRestoreTransport({fetch:async()=>Response.json({error:'Rate limit exceeded'},{status:429,headers:{'Retry-After':'7'}})});
  await assert.rejects(()=>limited({action:'range'}),e=>e.response.status===429 && e.response.headers['retry-after']==='7');
});
async function loadRestore(client,range) {
  let handler;
  const source=read('base44/functions/restoreLocalBackup/entry.ts').replace(/^import .*;\r?\n/gm,'');
  await new AsyncFunction('createClientFromRequest','s3DownloadRange','localZipRange','decryptLocalZipRange','localZipSize','Deno',source)(
    ()=>client,range,localZipRange,decryptLocalZipRange,localZipSize,{serve:fn=>{handler=fn;}}
  );
  return handler;
}
test('restore context coalesces database reads while authorizing every binary request',async()=>{
  let auth=0,reads=0,role='admin',downloads=0;
  const client={auth:{me:async()=>{auth++;return{role};}},asServiceRole:{entities:{
    BackupHistory:{get:async()=>{reads++;return{status:'success',backup_job_id:'j',storage_connection_id:'s',backup_file_path:'snapshot.zip'};}},
    BackupJob:{get:async()=>{reads++;return{};}},
    StorageConnection:{get:async()=>{reads++;return{storage_type:'s3_compatible'};}}
  }}};
  const range=async(_ep,_r,_b,_ak,_sk,_key,start,end,etag)=>{downloads++;return{bytes:new Uint8Array(end-start+1),etag,total:100};};
  const handler=await loadRestore(client,range);
  const request=()=>new Request('https://test.invalid',{method:'POST',body:JSON.stringify({history_id:'h',action:'range_binary',offset:0,length:32,etag:'fixed'})});
  const responses=await Promise.all([handler(request()),handler(request()),handler(request())]);
  assert.equal(reads,3);assert.equal(auth,3);assert.equal(downloads,3);
  for(const response of responses){assert.equal(response.headers.get('Content-Type'),'application/octet-stream');assert.equal((await response.arrayBuffer()).byteLength,32);}
  role='tecnico';
  assert.equal((await handler(request())).status,403);assert.equal(downloads,3);
});
test('backup lists coalesce core entity reads without sharing user authorization',async()=>{
  let role='admin',count=0;
  const rows=[{id:'row',client_id:'a',secret_access_key:'test-secret'}];
  const entity={filter:async()=>{count++;return rows;},list:async()=>{count++;return rows;}};
  const client={auth:{me:async()=>({role,email:'user@test.invalid',permissions:{'backup.read':true}})},asServiceRole:{entities:{
    Client:{filter:async()=>{count++;return[{id:'a',name:'Allowed',shared_with:['user@test.invalid']}];}},
    StorageConnection:entity,BackupJob:entity,BackupHistory:entity,Asset:entity
  }}};
  const source=read('base44/functions/listBackupData/entry.ts').replace(/^import .*;\r?\n/gm,'').replace('export default async function(req)','return async function(req)');
  const handler=await new AsyncFunction('createClientFromRequest',source)(()=>client);
  const request=()=>new Request('https://test.invalid',{method:'POST',body:'{}'});
  const results=await Promise.all([handler(request()),handler(request()),handler(request())]);
  assert.equal(count,5);
  for(const result of results){const data=await result.json();assert.equal(data.success,true);assert.equal(JSON.stringify(data).includes('test-secret'),false);}
  role='viewer';client.auth.me=async()=>({role,email:'different@test.invalid',permissions:{}});
  assert.equal((await handler(request())).status,403);
});
test('rate limits preserve retry semantics instead of being mislabeled as unauthorized',async()=>{
  const limited={auth:{me:async()=>{throw new Error('Rate limit exceeded');}}};
  const restore=await loadRestore(limited,async()=>{throw new Error('Should not download');});
  const response=await restore(new Request('https://test.invalid',{method:'POST',body:'{}'}));
  assert.equal(response.status,429);assert.equal(response.headers.get('Retry-After'),'3');
});
test('backup UI automatically recovers after rate limiting without a three-retry terminal screen',()=>{
  const page=read('src/pages/intranet/BackupService.jsx');
  assert.equal(page.includes('rateLimitRetryRef.current < 3'),false);
  assert.ok(page.includes('setSyncing(true)'));
  assert.ok(page.includes('loadDataRef.current?.()'));
  assert.ok(page.includes('30000'));
  assert.ok(page.includes('pendingLoadRef'));
});
