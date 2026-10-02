import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {mergeStorageUsage,rememberStorageUsage} from '../src/components/tecin/backup/storageUsageState.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const measuredAt=new Date().toISOString();
const conn={id:'s',client_id:'c',status:'connected',storage_type:'s3_compatible',bucket:'b',access_key_id:'key',secret_access_key:'secret',storage_used_gb:27.3};
function meter(scan) {
 const source=read('base44/shared/storageUsage.ts').replace(/^import .*;\r?\n/gm,'').replace('export function','function');
 return new Function('s3BucketUsageBytes',source+';return measureStorageUsage;')(scan);
}
async function refresh(rows, measure, role='admin', demos=[]) {
 const source=read('base44/functions/refreshStorageUsage/entry.ts').replace(/^import .*;\r?\n/gm,'').replace('export default async function(req)','return async function(req)');
 const entities={StorageConnection:{list:async()=>rows},Client:{filter:async()=>demos}};
 const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor;
 const run=await new AsyncFunction('createClientFromRequest','measureStorageUsage',source)(()=>({auth:{me:async()=>role?{role}:null},asServiceRole:{entities}}),measure);
 const response=await run(new Request('https://fixture',{method:'POST',body:'{}'}));
 return {status:response.status,data:await response.json()};
}
test('usage persists a complete byte count, supports decreases and legitimate empty buckets',async()=>{
 for (const bytes of [30.5*1024**3,1*1024**3,0]) {
  let saved;
  const row=await meter(async()=>bytes)({StorageConnection:{update:async(id,data)=>{assert.equal(id,'s');saved=data;}}},conn);
  assert.equal(row.storage_used_gb,bytes/1024**3);
  assert.deepEqual(saved,{storage_used_gb:row.storage_used_gb,storage_usage_updated_at:row.storage_usage_updated_at});
  assert.ok(Date.parse(row.storage_usage_updated_at));
  assert.equal(row.secret_access_key,undefined);
 }
});
test('partial listing and DB rate limits never overwrite or report an unpersisted measurement',async()=>{
 let updates=0;
 await assert.rejects(()=>meter(async()=>{throw Error('S3 page 2 failed');})({StorageConnection:{update:async()=>{updates++;}}},conn),/page 2/);
 assert.equal(updates,0);
 await assert.rejects(()=>meter(async()=>1)({StorageConnection:{update:async()=>{throw Error('Rate limit exceeded');}}},conn),/Rate limit/);
});
test('parallel requests coalesce the same bucket measurement',async()=>{
 let scanned=0,saved=0,release;
 const scan=new Promise(resolve=>{release=resolve;});
 const measure=meter(async()=>{scanned++;return scan;});
 const entities={StorageConnection:{update:async()=>{saved++;}}};
 const a=measure(entities,conn),b=measure(entities,conn);release(123);
 assert.deepEqual(await a,await b);assert.equal(scanned,1);assert.equal(saved,1);
});
test('automatic refresh excludes demo, disconnected and unsupported storages and reuses recent readings',async()=>{
 const rows=[conn,{...conn,id:'fresh',storage_usage_updated_at:measuredAt},{...conn,id:'demo',is_demo:true},{...conn,id:'democlient',client_id:'demo'},{...conn,id:'off',status:'disconnected'},{...conn,id:'local',storage_type:'local'}];
 const called=[];
 const {data}=await refresh(rows,async(_e,c)=>{called.push(c.id);return{id:c.id,storage_used_gb:30.5,storage_usage_updated_at:measuredAt};},'admin',[{id:'demo'}]);
 assert.deepEqual(called,['s']);assert.equal(data.measurements.length,2);assert.equal(data.measurements[0].storage_used_gb,30.5);
 assert.equal(JSON.stringify(data).includes('secret'),false);
});
test('automatic refresh preserves failed readings while updating other buckets and requires admin',async()=>{
 const {data}=await refresh([conn,{...conn,id:'ok'}],async(_e,c)=>{if(c.id==='s')throw Error('network');return{id:c.id,storage_used_gb:1,storage_usage_updated_at:measuredAt};});
 assert.deepEqual(data.failed,[{id:'s'}]);assert.equal(data.measurements[0].id,'ok');
 for(const role of ['tecnico',null]) {
  const result=await refresh([conn],async()=>{throw Error('must not scan');},role);
  assert.equal(result.status,role?403:401);
 }
});
test('a stale data-cache response cannot roll back fresh card totals; newer/lower values can replace them',()=>{
 const now={id:'s',storage_used_gb:30.5,storage_usage_updated_at:measuredAt};
 assert.equal(mergeStorageUsage([conn],[now])[0].storage_used_gb,30.5);
 const old={id:'s',storage_used_gb:40,storage_usage_updated_at:'2026-01-01T00:00:00Z'};
 assert.equal(mergeStorageUsage([now],[old])[0].storage_used_gb,30.5);
 assert.equal(mergeStorageUsage([now],[{...now,storage_used_gb:1}])[0].storage_used_gb,1);
 assert.equal(mergeStorageUsage([conn],[{...now,storage_used_gb:NaN}])[0].storage_used_gb,27.3);
 assert.deepEqual(mergeStorageUsage([],[now]),[]);
});
test('measurements from live reads survive switching to an older tab snapshot without keeping credentials',()=>{
 const updates=new Map();
 rememberStorageUsage(updates,[{id:'s',storage_used_gb:30.5,storage_usage_updated_at:measuredAt,secret_access_key:'secret'}]);
 rememberStorageUsage(updates,[{id:'s',storage_used_gb:27.3,storage_usage_updated_at:'2026-01-01T00:00:00Z'}]);
 assert.equal(mergeStorageUsage([conn],[...updates.values()])[0].storage_used_gb,30.5);
 assert.equal(updates.get('s').secret_access_key,undefined);
});
test('S3 bucket measurement visits every page and refuses truncated results without a token',async()=>{
 const source=read('base44/shared/s3Crypto.ts');
 const start=source.indexOf('export async function s3BucketUsageBytes');
 const body=source.slice(start,source.indexOf('// Lista todas as versões',start)).replace('export async function','async function');
 const make=pages=>new Function('assertPublicEndpoint','signRequest','buildListQuery','EMPTY_PAYLOAD_HASH','fetch',body+';return s3BucketUsageBytes;')(()=> 's3.example.com',async()=>({headers:{}}),params=>new URLSearchParams(params).toString(),'hash',async()=>new Response(pages.shift()));
 const scan=make(['<Size>100</Size><IsTruncated>true</IsTruncated><NextContinuationToken>next</NextContinuationToken>','<Size>200</Size><Size>300</Size><IsTruncated>false</IsTruncated>']);
 assert.equal(await scan('','','b','','',''),600);
 await assert.rejects(()=>make(['<Size>100</Size><IsTruncated>true</IsTruncated>'])('','','b','','',''),/incompleta/);
});
test('storage workflow runs every five minutes and UI test updates shared totals immediately',()=>{
 const workflow=JSON.parse(read('base44/workflows/AtualizarUsoStorage.jsonc'));
 assert.equal(workflow.trigger.config.cron_expression,'*/5 * * * *');
 assert.equal(workflow.definition.do[0].dispatch.with.function_name,'refreshStorageUsage');
 const panel=read('src/components/tecin/backup/StorageConnectionPanel.jsx'),page=read('src/pages/intranet/BackupService.jsx');
 assert.ok(panel.includes('onStorageUsage?.([result.measurement])'));
 assert.ok(page.includes('connections: measuredConnections'));
 assert.ok(page.includes('setInterval(refresh, 5 * 60 * 1000)'));
 for (const path of ['base44/functions/refreshStorageUsage/entry.ts','base44/shared/storageUsage.ts','base44/functions/checkStorageHealth/entry.ts']) assert.doesNotThrow(()=>transformSync(read(path),{loader:'ts'}));
});
