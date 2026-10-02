import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
import {originToRestorePath,restorePathLabel,inferLegacyOrigin} from '../src/components/tecin/backup/localOriginPaths.js';
import {openLocalBackup,safeLocalRestorePath} from '../src/components/tecin/backup/localRestoreDownload.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('changed backend functions and Graph helper have valid TypeScript syntax',()=>{
 for(const path of ['base44/functions/dispatchSaaSBackup/entry.ts','base44/shared/m365Graph.ts','base44/functions/generateAgentScript/entry.ts','base44/functions/restoreLocalBackup/entry.ts']){
  assert.doesNotThrow(()=>transformSync(read(path),{loader:'ts'}));
 }
});
test('Graph delta pagination calls heartbeat for every page and respects interrupted callbacks',async()=>{
 const source=read('base44/shared/m365Graph.ts');
 const body=source.slice(source.indexOf('export async function graphGetDelta')).replace('export async function','async function');
 const responses=[{value:[{id:'a'}],'@odata.nextLink':'https://graph.microsoft.com/next'},{value:[{id:'b'}],'@odata.deltaLink':'cursor'}];
 const delta=new Function('graphFetch',body+';return graphGetDelta;')(async()=>responses.shift());
 const pages=[];
 const result=await delta('token','/drive/delta',500,{},async items=>pages.push(items[0].id));
 assert.deepEqual(pages,['a','b']);assert.equal(result.deltaLink,'cursor');
 const interrupted=new Function('graphFetch',body+';return graphGetDelta;')(async()=>({value:[],'@odata.deltaLink':'cursor'}));
 await assert.rejects(()=>interrupted('token','/drive/delta',500,{},async()=>{throw Error('budget');}),/budget/);
});
test('restore shows complete drive and UNC hierarchy without flattening identical folder names',async()=>{
 for(const origin of ['C:\\Users\\PH\\OneDrive\\Documentos\\a.pdf','D:\\Documentos\\a.pdf','\\\\server\\share\\Documentos\\a.pdf']){
  const path=originToRestorePath(origin);
  assert.equal(restorePathLabel(path),origin);
  assert.doesNotThrow(()=>safeLocalRestorePath(path));
 }
 const files=['C:\\Documentos\\a.txt','D:\\Documentos\\a.txt'].map((source_path,i)=>({source_path,path:'origem_'+i+'_Documentos/a.txt',size:1,modified_at:'2026-10-01',object_key:'object-'+i}));
 const archive=await openLocalBackup(async()=>({data:{success:true,format:'sentix-local-v2',files}}),'history','');
 assert.deepEqual(archive.entries.map(e=>e.filename),['C/Documentos/a.txt','D/Documentos/a.txt']);
 assert.deepEqual(archive.entries.map(e=>e.originalPath),files.map(f=>f.source_path));
 assert.equal(inferLegacyOrigin('origem_1_Documentos/a.txt',['C:\\Users\\PH\\Documentos']),'C:\\Users\\PH\\Documentos\\a.txt');
 assert.equal(inferLegacyOrigin('origem_1_Documentos/a.txt',['C:\\Documentos','D:\\Documentos']),'');
 assert.equal(inferLegacyOrigin('origem_1_Documentos/a.txt','bad'),'');
});
test('demo filters preserve identity across equivalent renders and backup refresh depends on a primitive',()=>{
 const source=read('src/contexts/DemoModeContext.jsx');
 const hook=source.slice(source.indexOf('export function useDemoFilter'));
 let demoMode=false, previous, deps;
 const useMemo=(factory,next)=>{if(!deps||deps[0]!==next[0]){previous=factory();deps=next;}return previous;};
 const getFilter=new Function('useDemoMode','useMemo',hook.replaceAll('export function','function')+';return useDemoFilter;')(()=>({demoMode}),useMemo);
 const initial=getFilter();
 assert.strictEqual(getFilter(),initial);
 demoMode=true;assert.notStrictEqual(getFilter(),initial);
 assert.strictEqual(getFilter(),getFilter());
 const page=read('src/pages/intranet/BackupService.jsx');
 assert.ok(page.includes('[includeDemo, activeTab]')||page.includes('[includeDemo,activeTab]'));
 assert.equal(page.includes('[demoFilter.is_demo, activeTab]'),false);
});
function engine(graphGetDelta,upload=async()=>true){
 const source=read('base44/functions/dispatchSaaSBackup/entry.ts');
 const body=source.slice(source.indexOf('async function checkCancellation'),source.indexOf('async function backupTeams'));
 return new Function('graphGetDelta','graphGetAll','graphGet','immutableObjectKey','uploadDriveItem','safeSegment','MAX_FILE_BYTES','MAX_ITEMS_PER_SOURCE','PARALLEL_UPLOADS','MAX_DEPTH','MAX_USERS','MAIL_PARALLEL_UPLOADS','MAIL_RETRY_ATTEMPTS','OUTLOOK_IMMUTABLE_HEADERS',body+';return {backupSharePoint,copyDriveDelta,maybeUpdateProgress};')(
 graphGetDelta,async()=>{throw Error('Unexpected full traversal');},async()=>{throw Error('Unexpected item lookup');},async()=> 'immutable',upload,x=>String(x),1e12,5000,6,50,200,6,8,{});
}
const source={id:'source',tenant_id:'tenant',folder_selection:[{user_id:'drive',folder_id:'root',user_email:'Documents'}]};
const base44={asServiceRole:{entities:{SaaSSource:{get:async()=>source}}}};
test('unchanged selected SharePoint library uses one saved delta request and no uploads or folder traversal',async()=>{
 let requests=0,uploads=0;
 const e=engine(async(_token,url,_max,_headers,onPage)=>{requests++;assert.equal(url,'saved-cursor');await onPage([]);return {items:[],deltaLink:'next-cursor'};},async()=>{uploads++;return true;});
 const result=await e.backupSharePoint(base44,'token',{},source,null,Date.now()+10000,{},null,null,{drive:'saved-cursor'});
 assert.equal(requests,1);assert.equal(uploads,0);
 assert.equal(result.enumeration_complete,true);
 assert.deepEqual(result.delta_links,{drive:'next-cursor'});
});
test('failed uploads never advance SharePoint delta cursor',async()=>{
 const item={id:'file',name:'a.txt',file:{},size:1,eTag:'new',parentReference:{path:'/drive/root:/Docs'}};
 const e=engine(async()=>({items:[item],deltaLink:'next'}),async()=>false);
 const result=await e.backupSharePoint(base44,'token',{},source,null,Date.now()+10000,{},null,null,{drive:'saved'});
 assert.equal(result.errors.length,1);assert.deepEqual(result.delta_links,{});
});
test('transient Graph errors do not start an expensive fallback traversal; expired cursor restarts delta once',async()=>{
 let requests=0;
 const e=engine(async(_t,url)=>{requests++;if(url==='saved')throw Error('Graph API 410: resyncChangesApplyDifferences');return {items:[],deltaLink:'new'};});
 const result=await e.backupSharePoint(base44,'token',{},source,null,Date.now()+10000,{},null,null,{drive:'saved'});
 assert.equal(requests,2);assert.deepEqual(result.delta_links,{drive:'new'});
 const throttled=engine(async()=>{throw Error('Graph API 429');});
 const failed=await throttled.backupSharePoint(base44,'token',{},source,null,Date.now()+10000,{},null,null,{drive:'saved'});
 assert.equal(failed.enumeration_complete,false);assert.deepEqual(failed.delta_links,{});
 assert.match(failed.errors[0],/429/);
});
test('delta pagination publishes analysis heartbeat and refuses to advance when budget expires',async()=>{
 const updates=[];
 const e=engine(async(_t,_u,_m,_h,page)=>{await page([{file:{}}]);return {items:[],deltaLink:'next'};});
 const result=await e.backupSharePoint(base44,'token',{},source,null,Date.now()-1,{},null,{update:async v=>updates.push(v)},{drive:'saved'});
 assert.equal(result.timed_out,true);assert.deepEqual(result.delta_links,{});
 assert.equal(updates[0].backup_progress.phase,'analyzing');
 assert.ok(updates[0].backup_progress.updated_at);
});
test('progress writes are throttled and retain measured counters and current file',async()=>{
 const updates=[],e=engine(async()=>({items:[],deltaLink:'next'}));
 const ctx={phase:'copying',examined:12,unchanged:10,items:2,sizeBytes:2048,currentFile:'Docs/a.txt',queue:[],progress:{update:async v=>updates.push(v)}};
 await e.maybeUpdateProgress(ctx);await e.maybeUpdateProgress(ctx);
 assert.equal(updates.length,1);
 assert.equal(updates[0].backup_progress.examined,12);
 assert.equal(updates[0].backup_progress.current_file,'Docs/a.txt');
 assert.equal(updates[0].files_backed_up,2);
});
