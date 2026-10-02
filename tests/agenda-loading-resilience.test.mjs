import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {cachedAgendaRead,invalidateAgendaReads,isAgendaRateLimit} from '../base44/shared/agendaReads.ts';
import {readAgendaView,saveAgendaView,isAgendaLimited} from '../src/components/tecin/agenda/agendaViewCache.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function agenda(client, cache=(key,operation)=>operation()) {
 let handler;
 const source=transformSync(read('base44/functions/agendaBoard/entry.ts').replace(/^import .*;\r?\n/gm,''),{loader:'ts'}).code;
 new Function('createClientFromRequest','Deno','cachedAgendaRead','invalidateAgendaReads','isAgendaRateLimit',source)(()=>client,{serve:fn=>{handler=fn;}},cache,invalidateAgendaReads,isAgendaRateLimit);
 return handler;
}
const request=action=>new Request('https://fixture',{method:'POST',body:JSON.stringify({action})});
test('agenda and holidays expose throttling as retryable 429, not an internal 500',async()=>{
 const limited=async()=>{throw Error('Rate limit exceeded');};
 const run=agenda({auth:{me:async()=>({role:'admin'})},asServiceRole:{entities:{AgendaBoard:{filter:limited},AgendaHoliday:{list:limited}}}});
 for(const action of ['list','listHolidays']) {
  const response=await run(request(action));
  assert.equal(response.status,429);assert.equal(response.headers.get('Retry-After'),'30');
  assert.equal((await response.json()).success,false);
 }
});
test('backend read cache coalesces calls, is invalidated after editing, and does not cache failed reads',async()=>{
 invalidateAgendaReads();let count=0,release;
 const pending=new Promise(resolve=>{release=resolve;});
 const op=async()=>{count++;return pending;};
 const first=cachedAgendaRead('test',op),second=cachedAgendaRead('test',op);release([{id:'b'}]);
 assert.deepEqual(await first,await second);assert.equal(count,1);
 await cachedAgendaRead('test',op);assert.equal(count,1);
 invalidateAgendaReads();await cachedAgendaRead('test',op);assert.equal(count,2);
 await assert.rejects(()=>cachedAgendaRead('failure',async()=>{throw Error('database');}),/database/);
 assert.deepEqual(await cachedAgendaRead('failure',async()=>['recovered']),['recovered']);
});
test('cached raw rows are authorized again for every reader; demos are isolated',async()=>{
 invalidateAgendaReads();
 const boards=[{id:'shared',owner_email:'owner@example.com'},{id:'other',owner_email:'other@example.com'}];
 const cards=[{id:'mine',board_id:'shared',assigned_to:['tech@example.com']},{id:'notmine',board_id:'other',assigned_to:['other@example.com']}];
 let user={role:'admin',email:'admin@example.com'},queries=0;
 const client={auth:{me:async()=>user},asServiceRole:{entities:{AgendaBoard:{filter:async()=>{queries++;return boards;}},AgendaColumn:{list:async()=>[{board_id:'shared'},{board_id:'other'}]},AgendaCard:{filter:async()=>cards}}}};
 const run=agenda(client,cachedAgendaRead);
 assert.equal((await(await run(request('list'))).json()).boards.length,2);
 user={role:'tecnico',email:'tech@example.com',permissions:{'agenda.read':true}};
 const data=await(await run(request('list'))).json();
 assert.equal(queries,1);assert.deepEqual(data.boards.map(b=>b.id),['shared']);assert.deepEqual(data.cards.map(c=>c.id),['mine']);assert.equal(data.columns.length,1);
 user={role:'tecnico',email:'other@example.com'};assert.equal((await run(request('list'))).status,403);
});
test('F5 agenda snapshot is user/role/demo scoped, expires, and excludes auxiliary asset/client data',()=>{
 const rows=new Map(),storage={setItem:(k,v)=>rows.set(k,v),getItem:k=>rows.get(k)};
 const user={id:'u',role:'admin'},data={boards:[{id:'b'}],columns:[],cards:[{title:'Task'}],assets:[{smb_password:'secret'}]},now=1000000;
 saveAgendaView(user,false,data,storage,now);
 assert.equal(readAgendaView(user,false,storage,now+1).cards[0].title,'Task');
 assert.equal(readAgendaView(user,false,storage,now+1).assets,undefined);
 assert.equal(readAgendaView({id:'other',role:'admin'},false,storage,now+1),null);
 assert.equal(readAgendaView({id:'u',role:'tecnico'},false,storage,now+1),null);
 assert.equal(readAgendaView(user,true,storage,now+1),null);
 assert.equal(readAgendaView(user,false,storage,now+300000),null);
});
test('legacy wrapped 500 throttling is recognized and core boards are applied before metadata reads',()=>{
 assert.ok(isAgendaLimited({response:{status:500,data:{error:'Rate limit exceeded'}},message:'Request failed with status code 500'}));
 const workspace=read('src/components/tecin/agenda/AgendaWorkspace.jsx'),page=read('src/pages/intranet/Agenda.jsx');
 assert.ok(workspace.indexOf('setBoards(boardRows)') < workspace.indexOf('const metadataScope ='));
 assert.ok(workspace.includes('if (!boards.length && loadError)'));
 assert.ok(!workspace.includes('is_demo: isDemoMode }).catch(() => null)'));
 assert.ok(page.includes('holidaysBusyRef.current'));
 assert.ok(page.includes('loadHolidaysRef.current?.()'));
});
