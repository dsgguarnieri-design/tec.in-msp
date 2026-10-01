import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ZipWriter, Uint8ArrayReader, Uint8ArrayWriter} from '@zip.js/zip.js';
import {compactSelectedPaths, pathCovered} from '../src/components/tecin/backup/localSourceSelection.js';
import {validateLocalManifest, readLocalManifest, referencedLocalObjects} from '../base44/shared/localSnapshots.ts';
import {openLocalBackup} from '../src/components/tecin/backup/localRestoreDownload.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const key='local-jobs/job/objects/'+'a'.repeat(64)+'-'+'b'.repeat(64)+'.zip';
const file=(path='Docs/a.txt')=>({path,object_key:key,size:5,stored_size:200,modified_at:'2026-10-01T00:00:00Z'});
const manifest=()=>({format:'sentix-local-v2',job_id:'job',files:[file()]});
test('folder selection covers nested files, every drive and UNC without matching siblings',()=>{
 for(const parent of ['C:\\','D:\\Docs','\\\\server\\share\\Docs']){
  assert.equal(pathCovered(parent+'\\sub\\file.txt',[parent]),true);
  assert.equal(pathCovered(parent.toLowerCase(),[parent]),true);
 }
 assert.equal(pathCovered('D:\\Docs-old\\a.txt',['D:\\Docs']),false);
 assert.deepEqual(compactSelectedPaths(['D:\\Docs\\a.txt','D:\\Docs','d:\\docs\\sub','C:\\x.txt']),['D:\\Docs','C:\\x.txt']);
 const dialog=read('src/components/tecin/backup/AddBackupJobDialog.jsx');
 assert.ok(dialog.includes('source_paths: paths.join'));
});
test('local manifests reject cross-job objects, duplicate names and unsafe paths',()=>{
 assert.equal(validateLocalManifest(manifest(),'job').files.length,1);
 for(const path of ['../escape','C:/escape','/escape']){
  assert.throws(()=>validateLocalManifest({...manifest(),files:[file(path)]},'job'));
 }
 assert.throws(()=>validateLocalManifest({...manifest(),job_id:'other'},'job'));
 assert.throws(()=>validateLocalManifest({...manifest(),files:[{...file(),object_key:key.replace('/job/','/other/')}]},'job'));
 assert.throws(()=>validateLocalManifest({...manifest(),files:[file(),file('docs/A.txt')]},'job'));
 assert.equal(referencedLocalObjects([manifest(),manifest()]).size,1);
});
test('catalog reads are bounded and fail closed on changed storage versions',async()=>{
 const bytes=new TextEncoder().encode(JSON.stringify(manifest()));
 const fetcher=async(...args)=>({bytes:bytes.slice(args[6],args[7]+1),total:bytes.length,etag:'fixed'});
 assert.equal((await readLocalManifest({},'local-jobs/job/snapshots/1.json','job',fetcher)).files.length,1);
 await assert.rejects(()=>readLocalManifest({},'local-jobs/other/snapshots/1.json','job',fetcher));
 let calls=0;
 await assert.rejects(()=>readLocalManifest({},'local-jobs/job/snapshots/1.json','job',async(...args)=>{
  const result=await fetcher(...args); if(++calls>1)result.etag='changed'; return result;
 }),/mudou/);
});
test('complete local catalogs restore selected reused objects without downloading unselected content',async()=>{
 const writer=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false});
 await writer.add('content',new Uint8ArrayReader(new TextEncoder().encode('alpha')));
 const bytes=await writer.close();
 const requests=[];
 const invoke=async body=>{
  requests.push(body);
  if(!body.object_key)return {data:{success:true,...manifest(),files:[file(),{...file('Docs/b.txt'),object_key:key.replace('a'.repeat(64),'c'.repeat(64))}]}};
  assert.equal(body.object_key,key);
  if(body.action==='metadata')return {data:{success:true,size:bytes.length,etag:'fixed'}};
  return {data:{success:true,etag:'fixed',bytes:bytes.slice(body.offset,body.offset+body.length)}};
 };
 const archive=await openLocalBackup(invoke,'history','');
 assert.equal(archive.entries.length,2);
 assert.equal(requests.length,1,'catalog must not download object contents');
 const result=await archive.entries[0].getData(new Uint8ArrayWriter(),{useWebWorkers:false,checkSignature:true});
 assert.equal(new TextDecoder().decode(result),'alpha');
 assert.ok(requests.slice(1).every(r=>r.object_key===key));
 await archive.reader.close();
});
test('restore endpoint authorizes object keys against the selected version only',async()=>{
 const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 const source=read('base44/functions/restoreLocalBackup/entry.ts').replace(/^import .*;\r?\n/gm,'');
 let handler,downloads=0;
 const client={auth:{me:async()=>({role:'admin'})},asServiceRole:{entities:{
  BackupHistory:{get:async()=>({status:'success',run_type:'incremental',backup_file_path:'local-jobs/job/snapshots/1.json',backup_job_id:'job',storage_connection_id:'storage'})},
  BackupJob:{get:async()=>({id:'job',encryption_enabled:false})},
  StorageConnection:{get:async()=>({storage_type:'s3_compatible'})}
 }}};
 await new AsyncFunction('createClientFromRequest','Deno','readLocalManifest','s3DownloadRange',source)(
  ()=>client,{serve:fn=>handler=fn},async()=>manifest(),async()=>{downloads++;throw new Error('unexpected');}
 );
 const request=body=>new Request('https://test.invalid',{method:'POST',body:JSON.stringify({history_id:'h',action:'metadata',...body})});
 const list=await (await handler(request({}))).json();
 assert.equal(list.files.length,1);
 const invalid=await (await handler(request({object_key:key.replace('/job/','/other/')}))).json();
 assert.equal(invalid.success,false);
 assert.equal(downloads,0);
});
test('UI preserves SaaS cards on transient failures and ignores stale tab responses',()=>{
 const page=read('src/pages/intranet/BackupService.jsx');
 const panel=read('src/components/tecin/backup/SaaSSourcePanel.jsx');
 assert.ok(page.includes('activeTabRef.current !== activeTab'));
 assert.ok(page.includes('emptySaasRef'));
 assert.ok(page.includes('saasSourcesRef.current.length'));
 assert.equal(panel.includes('setRunningHistories([])'),false);
 assert.equal(panel.includes('setTasks([])'),false);
 assert.ok(panel.includes('15000'));
 const agent=read('base44/functions/generateAgentScript/entry.ts');
 assert.ok(agent.includes('Get-S3ObjectLength'));
 assert.ok(agent.includes('uploaded_size_mb'));
 assert.equal(agent.includes(' -and $script:ProgressPhase -eq $Phase'),false);
 const retention=read('base44/functions/cleanupOldBackups/entry.ts');
 assert.ok(retention.includes('referencedLocalObjects(manifests)'));
 assert.ok(retention.includes('age < 86400000'));
});
