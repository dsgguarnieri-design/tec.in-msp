import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const permissionCode=read('base44/shared/permissions.ts').replace(/export /g,'');
const {hasPermission}=new Function(permissionCode+';return {hasPermission};')();
const request=()=>new Request('https://test.invalid',{method:'POST',body:JSON.stringify({asset_id:'a'})});
function load(name,client){
 const code=read('base44/functions/'+name+'/entry.ts').replace(/^import .*;\r?\n/gm,'').replace(/: any\[\]/g,'');
 let handler;
 if(code.includes('Deno.serve'))new Function('createClientFromRequest','hasPermission','Deno',code)(()=>client,hasPermission,{serve:h=>handler=h});
 else handler=new Function('createClientFromRequest','hasPermission',code.replace('export default async function(req)','return async function(req)'))(()=>client,hasPermission);
 return handler;
}
function fixture(user){
 const audits=[];
 const asset={id:'a',client_id:'c',anydesk_id:'123',anydesk_password:'synthetic-test-secret',agent_secret:'synthetic-agent-secret'};
 const entities={
 Asset:{get:async()=>asset,filter:async()=>[asset,{id:'foreign',client_id:'other'}]},
 Client:{get:async()=>({id:'c',shared_with:['allowed@test.invalid']}),filter:async()=>[{id:'c',shared_with:['allowed@test.invalid']}]},
 AuditLog:{create:async row=>audits.push(row)}
 };
 for(const name of ['AssetActivity','AssetSession','AssetScreenshot','AssetTask','MonitoringAlert'])entities[name]={filter:async()=>[],list:async()=>[]};
 return {audits,asset,entities,client:{auth:{me:async()=>user},asServiceRole:{entities}}};
}
test('module permissions honor explicit denials and do not grant managers blanket access',()=>{
 assert.equal(hasPermission({role:'gestor'},'assets.read'),false);
 assert.equal(hasPermission({role:'tecnico'},'assets.read'),true);
 assert.equal(hasPermission({role:'tecnico',permissions:{'assets.read':false}},'assets.read'),false);
});
test('asset and monitoring endpoints reject unauthenticated or unauthorized users',async()=>{
 for(const name of ['listAccessibleAssets','listMonitoringData']){
  for(const [user,status] of [[null,401],[{role:'gestor'},403],[{role:'tecnico',permissions:{'assets.read':false,'monitoring.read':false}},403]]){
   const f=fixture(user);assert.equal((await load(name,f.client)(request())).status,status);
  }
 }
});
test('asset and monitoring lists scope companies and never expose remote secrets',async()=>{
 for(const name of ['listAccessibleAssets','listMonitoringData']){
  const f=fixture({role:'tecnico',email:'allowed@test.invalid'});
  const response=await load(name,f.client)(request());const data=await response.json();
  assert.equal(data.success,true);assert.deepEqual(data.assets.map(a=>a.id),['a']);
  assert.equal(JSON.stringify(data).includes('synthetic-'),false);
 }
});
test('remote credentials require action permission and company access',async()=>{
 for(const user of [{role:'tecnico',email:'allowed@test.invalid'},{role:'tecnico',email:'other@test.invalid',permissions:{'agent.use':true}}]){
  const f=fixture(user);assert.equal((await load('getAssetRemoteCredential',f.client)(request())).status,403);assert.equal(f.audits.length,0);
 }
});
test('authorized remote credential access is audited and cannot be cached',async()=>{
 const f=fixture({role:'tecnico',email:'allowed@test.invalid',permissions:{'agent.use':true}});
 const response=await load('getAssetRemoteCredential',f.client)(request());
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal((await response.json()).password,f.asset.anydesk_password);
 assert.equal(f.audits.length,1);assert.equal(JSON.stringify(f.audits).includes('synthetic-test-secret'),false);
});
test('audit failure prevents credential disclosure',async()=>{
 const f=fixture({role:'admin',email:'admin@test.invalid'});f.entities.AuditLog.create=async()=>{throw Error('offline')};
 const response=await load('getAssetRemoteCredential',f.client)(request());
 assert.equal(response.status,500);assert.equal((await response.text()).includes('synthetic-test-secret'),false);
});
test('asset schema blocks direct remote password reads',()=>{
 assert.equal(JSON.parse(read('base44/entities/Asset.jsonc')).properties.anydesk_password.rls.read,false);
});
