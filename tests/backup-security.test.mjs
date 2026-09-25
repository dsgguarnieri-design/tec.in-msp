import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
const load = async (name, client, services = {}) => {
  const code = readFileSync(new URL('../base44/functions/'+name+'/entry.ts', import.meta.url),'utf8')
    .replace(/^import .*;\r?\n/gm,'').replace('export default async function(req)', 'return async function(req)');
  return new AsyncFunction('createClientFromRequest','s3ValidateConnection',code)(
    ()=>client,
    services.s3ValidateConnection || (async()=>true)
  );
};
const request = body => new Request('https://test.invalid',{method:'POST',body:JSON.stringify(body)});
function fixture(role='admin') {
 const source={id:'source',client_id:'a',provider:'onedrive',tenant_id:'tenant.example.com',destination_storage_id:'storage',encryption_enabled:true,encryption_password:'test-only-password',retention_days:30,items_backed_up:3,last_backup_status:'success'};
 const storage={id:'storage',client_id:'a',storage_type:'s3_compatible',display_name:'Test',endpoint:'s3.example.com',bucket:'test',access_key_id:'test-key',secret_access_key:'test-secret'};
 const writes=[];
 const e={
  Client:{get:async id=>({id})},
  SaaSSource:{get:async()=>source,update:async(id,data)=>{writes.push(data);return {id}},create:async data=>{writes.push(data);return {id:'new'}}},
  StorageConnection:{get:async id=>({...storage,id,client_id:id==='foreign'?'b':'a'}),update:async(id,data)=>{writes.push(data);return {id}},create:async data=>{writes.push(data);return{id:'new'}}}
 };
 return {source,storage,writes,client:{auth:{me:async()=>role?{role,email:'admin@test.invalid'}:null},asServiceRole:{entities:e}}};
}
test('configuration rejects unauthenticated and non-admin callers',async()=>{
 for(const [role,status] of [[null,401],['tecnico',403]]) {
  const f=fixture(role); const handler=await load('saveBackupConfiguration',f.client);
  assert.equal((await handler(request({kind:'source'}))).status,status); assert.equal(f.writes.length,0);
 }
});
test('editing a source preserves its password and accepts tenant domains / retention zero',async()=>{
 const f=fixture();const handler=await load('saveBackupConfiguration',f.client);
 const response=await handler(request({kind:'source',id:'source',data:{display_name:'Updated',encryption_password:'',retention_days:0}}));
 assert.equal(response.status,200);assert.equal(f.writes.length,1);
 assert.equal(Object.hasOwn(f.writes[0],'encryption_password'),false);
 assert.equal(f.writes[0].retention_days,0);
 assert.equal(JSON.stringify(await response.json()).includes('test-only-password'),false);
});
test('legacy encryption cannot change even when current password is correct',async()=>{
 const f=fixture(); const handler=await load('saveBackupConfiguration',f.client);
 const response=await handler(request({kind:'source',id:'source',current_password:f.source.encryption_password,data:{encryption_password:'different'}}));
 assert.equal(response.status,200);assert.equal(f.writes.length,0);
});
test('a source cannot target another company storage',async()=>{
 const f=fixture();const handler=await load('saveBackupConfiguration',f.client);
 const response=await handler(request({kind:'source',data:{...f.source,destination_storage_id:'foreign'}}));
 assert.equal(response.status,200);assert.equal(f.writes.length,0);
});
test('blank storage secrets are preserved',async()=>{
 const f=fixture();const handler=await load('saveBackupConfiguration',f.client);
 const response=await handler(request({kind:'storage',id:'storage',data:{display_name:'Updated',access_key_id:'',secret_access_key:''}}));
 assert.equal(response.status,200);
 assert.equal(Object.hasOwn(f.writes[0],'secret_access_key'),false);
 assert.equal(Object.hasOwn(f.writes[0],'access_key_id'),false);
});
test('storage configuration rejects account email used as an S3 access key',async()=>{
 const f=fixture();let validated=false;
 const handler=await load('saveBackupConfiguration',f.client,{s3ValidateConnection:async()=>{validated=true;}});
 const response=await handler(request({kind:'storage',data:{...f.storage,id:undefined,access_key_id:'admin@example.com'}}));
 assert.equal(response.status,200);assert.equal(f.writes.length,0);assert.equal(validated,false);
 assert.match((await response.json()).error,/não o e-mail/i);
});
test('storage is saved as connected only after live S3 validation succeeds',async()=>{
 const f=fixture();let validated=false;
 const handler=await load('saveBackupConfiguration',f.client,{s3ValidateConnection:async()=>{validated=true;}});
 const response=await handler(request({kind:'storage',data:{...f.storage,id:undefined,access_key_id:'VALIDACCESSKEY123'}}));
 assert.equal(response.status,200);assert.equal(validated,true);assert.equal(f.writes.length,1);
 assert.equal(f.writes[0].status,'connected');assert.equal(f.writes[0].last_test_status,'success');
});
test('storage is not persisted when live S3 validation fails',async()=>{
 const f=fixture();
 const handler=await load('saveBackupConfiguration',f.client,{s3ValidateConnection:async()=>{throw new Error('Access Key ID não reconhecida pelo provedor S3');}});
 const response=await handler(request({kind:'storage',data:{...f.storage,id:undefined,access_key_id:'INVALIDACCESSKEY123'}}));
 assert.equal(response.status,200);assert.equal(f.writes.length,0);
 assert.match((await response.json()).error,/não reconhecida/i);
});
test('backup list scopes data to shared companies and strips nested secrets',async()=>{
 const rows=[{id:'one',client_id:'a',secret_access_key:'must-not-leak',nested:{token:'must-not-leak',safe:true}},{id:'two',client_id:'b'}];
 const entity={filter:async()=>rows,list:async()=>rows};
 const entities=Object.fromEntries(['StorageConnection','BackupJob','BackupHistory','Asset','Partner','SaaSSource','AuditLog'].map(k=>[k,entity]));
 entities.Client={filter:async()=>[{id:'a',name:'Allowed',shared_with:['user@test.invalid']},{id:'b',name:'Denied',shared_with:[]}]};
 const handler=await load('listBackupData',{auth:{me:async()=>({role:'tecnico',email:'user@test.invalid',permissions:{'backup.read':true}})},asServiceRole:{entities}});
 const response=await handler(request({}));const data=await response.json();
 assert.equal(data.success,true);assert.deepEqual(data.clients,[{id:'a',name:'Allowed'}]);
 assert.equal(data.connections.length,1);assert.equal(JSON.stringify(data).includes('must-not-leak'),false);
 assert.equal(data.connections[0].nested.safe,true);assert.equal(data.partners.length,0);
});
test('secret fields reject direct reads and writes',()=>{
 for(const [name,keys] of [['StorageConnection',['access_key_id','secret_access_key','smb_password','cloud_access_token','cloud_refresh_token']],['SaaSSource',['encryption_password']]]) {
  const schema=JSON.parse(readFileSync(new URL('../base44/entities/'+name+'.jsonc',import.meta.url),'utf8'));
  for(const key of keys)assert.deepEqual(schema.properties[key].rls,{read:false,write:false});
  assert.deepEqual(schema.rls.read,{user_condition:{role:'admin'}});
 }
});

