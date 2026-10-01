import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
async function handlerFor(client) {
  let handler;
  const source=read('base44/functions/browseAssetFolders/entry.ts').replace(/^import .*;\r?\n/gm,'');
  await new AsyncFunction('createClientFromRequest','Deno',source)(()=>client,{serve:fn=>{handler=fn;}});
  return handler;
}
const request=()=>new Request('https://test.invalid',{method:'POST',body:JSON.stringify({asset_id:'a',path:''})});
test('folder explorer opens once without restarting on parent selection or toast changes',()=>{
  const source=read('src/components/tecin/backup/FolderExplorer.jsx');
  assert.ok(source.includes('[open, assetId, browse]'));
  assert.ok(source.includes('[assetId, applyView]'));
  assert.ok(source.includes('selectedPathsRef.current || []'));
  assert.ok(source.includes('return () => { requestIdRef.current += 1; }'));
  assert.equal(source.includes('[open, assetId, selectedPaths, browse]'),false);
});
test('asset rate limiting is not reported as a missing machine and creates no browse task',async()=>{
  let created=0;
  const handler=await handlerFor({auth:{me:async()=>({role:'admin'})},asServiceRole:{entities:{
    Asset:{get:async()=>{throw Object.assign(new Error('Rate limit exceeded'),{status:429});}},
    AssetTask:{create:async()=>{created++;}}
  }}});
  const response=await handler(request());
  assert.equal(response.status,429);
  assert.equal(response.headers.get('Retry-After'),'5');
  assert.equal(created,0);
  assert.match((await response.json()).error,/Limite temporário/);
});
test('a genuinely deleted asset remains distinguishable from a transient failure',async()=>{
  const handler=await handlerFor({auth:{me:async()=>({role:'admin'})},asServiceRole:{entities:{
    Asset:{get:async()=>{throw Object.assign(new Error('Not found'),{response:{status:404}});}}
  }}});
  const response=await handler(request());
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,'Ativo não encontrado');
});
test('unauthorized folder browsing never consults assets',async()=>{
  const handler=await handlerFor({auth:{me:async()=>({role:'viewer'})}});
  assert.equal((await handler(request())).status,401);
});
