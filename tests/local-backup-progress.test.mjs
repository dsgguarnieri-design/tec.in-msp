import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
async function handlerFor(entities,secret='secret') {
 const source=read('base44/functions/reportLocalBackupProgress/entry.ts').replace(/^import .*;\r?\n/gm,'').replace('export default async function(req)','return async function(req)');
 return new AsyncFunction('createClientFromRequest','Deno',source)(()=>({asServiceRole:{entities}}),{env:{get:()=>secret}});
}
const request=(extra={},secret='secret')=>new Request('https://test.invalid',{method:'POST',headers:{'x-agent-secret':secret},body:JSON.stringify({task_id:'t',hostname:'NOTE',client_id:'c',phase:'uploading',bytes_done:50,bytes_total:100,...extra})});
test('progress endpoint validates the agent, task ownership and active job',async()=>{
 let saved,updates=0;
 const entities={
  AssetTask:{get:async()=>({id:'t',asset_id:'a',task_type:'backup_full',status:'running',backup_job_id:'j'})},
  Asset:{get:async()=>({id:'a',hostname:'NOTE',client_id:'c'})},
  BackupJob:{get:async()=>({id:'j',asset_id:'a',last_run_status:'running'}),update:async(_id,data)=>{updates++;saved=data;}}
 };
 const handler=await handlerFor(entities);
 assert.equal((await handler(request({},'wrong'))).status,401);
 assert.equal((await handler(request({hostname:'OTHER'}))).status,403);
 assert.equal((await handler(request())).status,200);
 assert.equal(saved.backup_progress.bytes_done,50);
 assert.equal(saved.backup_progress.task_id,'t');
 assert.equal(updates,1);
 entities.AssetTask.get=async()=>({status:'cancel_requested',task_type:'backup_full'});
 assert.equal((await handler(request())).status,409);
 assert.equal(updates,1);
});
test('progress never accepts invalid stages and clamps invalid byte counts',async()=>{
 let saved;
 const entities={
  AssetTask:{get:async()=>({id:'t',asset_id:'a',task_type:'backup_full',status:'running',backup_job_id:'j'})},
  Asset:{get:async()=>({id:'a',hostname:'NOTE',client_id:'c'})},
  BackupJob:{get:async()=>({id:'j',asset_id:'a',last_run_status:'running'}),update:async(_id,data)=>{saved=data;}}
 };
 const handler=await handlerFor(entities);
 assert.equal((await handler(request({phase:'success'}))).status,400);
 await handler(request({bytes_done:1000,bytes_total:100}));
 assert.equal(saved.backup_progress.bytes_done,100);
});
test('agent reports measured bytes using bounded buffers and throttles progress',()=>{
 const source=read('base44/functions/generateAgentScript/entry.ts');
 assert.ok(source.includes('reportLocalBackupProgress'));
 assert.ok(source.includes('TotalSeconds -lt 30'));
 assert.ok(source.includes('Copy-BackupSource -Source $f.FullName'));
 assert.ok(source.includes('Copy-BackupStream -InputStream $inputStream'));
 assert.ok(source.includes('$OutputStream.Write($buffer, 0, $read)'));
 assert.ok(source.includes('Phase "compressing"'));
});
test('job progress identifies the current stage and never presents a stale run as current',()=>{
 const panel=read('src/components/tecin/backup/BackupJobPanel.jsx');
 assert.ok(panel.includes('job.backup_progress'));
 assert.ok(panel.includes('Date.parse(job.last_run_at'));
 assert.ok(panel.includes('cópia do arquivo atual'));
 assert.ok(panel.includes('isso não confirma que a cópia parou'));
 const page=read('src/pages/intranet/BackupService.jsx');
 assert.ok(page.includes('Math.max(15000, 15000 - elapsed)'));
 assert.ok(page.includes('activeTab === "audit" ?'));
});
