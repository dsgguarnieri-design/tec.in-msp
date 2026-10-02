import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dueSlot,computeNextRun} from '../base44/shared/localSchedule.ts';
import {readBackupView,saveBackupView} from '../src/components/tecin/backup/backupViewCache.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const now=Date.parse('2026-10-02T13:05:00Z');
const job={id:'job',asset_id:'asset',client_id:'client',storage_connection_id:'storage',status:'active',schedule:'daily',run_at_times:['09:30'],last_run_at:'2026-10-02T12:00:55Z',next_run_at:'2026-10-03T12:30:00Z',created_date:'2026-10-01T10:00:00Z',last_run_status:'success'};
test('a 09:30 slot incorrectly moved to tomorrow is recovered today in Brasilia',()=>{
 assert.equal(dueSlot(job,now),'2026-10-02T12:30:00.000Z');
 assert.equal(dueSlot({...job,last_run_at:'2026-10-02T12:30:01Z'},now),null);
 assert.equal(dueSlot({...job,created_date:'2026-10-02T12:31:00Z'},now),null);
 assert.equal(dueSlot(job,Date.parse('2026-10-02T12:29:59Z')),null);
 assert.equal(computeNextRun(job,Date.parse('2026-10-02T12:01:00Z')),'2026-10-02T12:30:00.000Z');
});
test('weekly/monthly slots and multiple times respect selected days and avoid historical catch-up',()=>{
 assert.equal(dueSlot({...job,schedule:'weekly',days_of_week:[5]},now),'2026-10-02T12:30:00.000Z');
 assert.equal(dueSlot({...job,schedule:'weekly',days_of_week:[4]},now),null);
 assert.equal(dueSlot({...job,schedule:'monthly',days_of_month:[2]},now),'2026-10-02T12:30:00.000Z');
 assert.equal(dueSlot({...job,schedule:'monthly',days_of_month:[1]},now),null);
 assert.equal(dueSlot({...job,run_at_times:['08:00','09:30','12:00']},now),'2026-10-02T12:30:00.000Z');
});
async function dispatcher(entities) {
 const code=read('base44/functions/dispatchBackupJobs/entry.ts').replace(/^import .*;\r?\n/gm,'').replace('export default async function(req)','return async function(req)');
 class Clock extends Date {static now(){return now;}}
 const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor;
 return new AsyncFunction('createClientFromRequest','dueSlot','Date',code)(()=>({asServiceRole:{entities}}),dueSlot,Clock);
}
test('scheduler dispatches a recovered due job exactly once and respects active-task guard',async()=>{
 let current={...job},created=0,tasks=[];
 const entities={
  BackupJob:{filter:async()=>[current],update:async(_id,data)=>{current={...current,...data};}},
  AssetTask:{filter:async({status})=>tasks.filter(t=>t.status===status),create:async data=>{created++;tasks.push({...data,id:'task'});return{id:'task'};}},
  StorageConnection:{get:async()=>({id:'storage',status:'connected',storage_type:'s3_compatible'})},
  Asset:{get:async()=>({registered_by_agent:true,last_seen_at:new Date(now-1000).toISOString(),hostname:'PC'})},
  BackupHistory:{create:async()=>({id:'history'}),update:async()=>{}}
 };
 const run=await dispatcher(entities);
 const request=()=>new Request('https://fixture',{method:'POST',body:'{}'});
 assert.equal((await(await run(request())).json()).dispatched,1);
 assert.equal(current.next_run_at,'2026-10-03T12:30:00.000Z');
 assert.equal((await(await run(request())).json()).dispatched,0);
 current={...job};assert.equal((await(await run(request())).json()).dispatched,0);
 assert.equal(created,1);
});
test('rate-limited active-task lookup never becomes an empty list and a duplicate task',async()=>{
 let creates=0;
 const run=await dispatcher({BackupJob:{filter:async()=>[job]},AssetTask:{filter:async()=>{throw Error('Rate limit exceeded');},create:async()=>{creates++;}}});
 const result=await(await run(new Request('https://fixture',{method:'POST',body:'{}'}))).json();
 assert.equal(result.success,false);assert.equal(creates,0);
});
test('F5 snapshot is user/role/demo/section scoped, bounded and strips nested credentials',()=>{
 const rows=new Map(),storage={setItem:(key,value)=>rows.set(key,value),getItem:key=>rows.get(key)};
 saveBackupView('user','admin',false,'jobs',{success:true,jobs:[{job_name:'Files',encryption_password:'secret',nested:{secret_access_key:'secret',label:'safe'}}]},storage,now);
 const cached=readBackupView('user','admin',false,'jobs',storage,now+1);
 assert.equal(cached.jobs[0].job_name,'Files');assert.equal(cached.jobs[0].encryption_password,undefined);
 assert.deepEqual(cached.jobs[0].nested,{label:'safe'});
 for(const args of [['other','admin',false,'jobs'],['user','tecnico',false,'jobs'],['user','admin',true,'jobs'],['user','admin',false,'saas']]){
  assert.equal(readBackupView(...args,storage,now+1),null);
 }
 assert.equal(readBackupView('user','admin',false,'jobs',storage,now+300000),null);
});
test('agenda prevents overlapping reloads, coalesces realtime and does not synchronize providers on board startup',()=>{
 const workspace=read('src/components/tecin/agenda/AgendaWorkspace.jsx'),page=read('src/pages/intranet/Agenda.jsx');
 assert.ok(workspace.includes('if (agendaLoadBusy.current) return'));
 assert.ok(workspace.includes('cachedMetadata.at < 300000'));
 assert.ok(workspace.includes('}, 5000)'));
 assert.equal(workspace.includes('}, 350)'),false);
 assert.ok(page.includes('if (view === "board") return'));
 assert.ok(page.includes('eventsRetryRef'));
});
