import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {downloadBackupFile,safeRestoreSegments} from '../src/components/tecin/backup/restoreDownload.js';

function sink() {
 const chunks=[];let closed=false,aborted=false;
 return {chunks,get closed(){return closed},get aborted(){return aborted},
  handle:{createWritable:async()=>new WritableStream({write(c){chunks.push(Buffer.from(c))},close(){closed=true},abort(){aborted=true}})}};
}
test('stream writes each decoded chunk and closes the destination',async()=>{
 const target=sink();let calls=0;
 await downloadBackupFile({sourceId:'test',password:'test',file:{key:'root/file.enc',name:'file.enc',size:80*1024*1024},handle:target.handle,invoke:async body=>{
  assert.equal(body.action,'download_chunk');
  const n=calls++;if(n)assert.equal(body.etag,'v1');
  return {data:{success:true,content_base64:Buffer.from(n?'world':'hello ').toString('base64'),etag:'v1',next_offset:n?11:6,total:11,eof:n===1,compressed:false}};
 }});
 assert.equal(Buffer.concat(target.chunks).toString(),'hello world');assert.equal(target.closed,true);assert.equal(calls,2);
});
test('gzip is decompressed while streaming to destination',async()=>{
 const target=sink(),original=Buffer.from('Test restoration '.repeat(5000)),data=gzipSync(original);
 await downloadBackupFile({sourceId:'test',file:{key:'root/file.gz.enc',name:'file.gz.enc',size:data.length},handle:target.handle,invoke:async()=>({data:{success:true,content_base64:data.toString('base64'),etag:'v1',next_offset:data.length,total:data.length,eof:true,compressed:true}})});
 assert.deepEqual(Buffer.concat(target.chunks),original);assert.equal(target.closed,true);
});
test('failed chunks abort rather than commit a partial destination',async()=>{
 const target=sink();let calls=0;
 await assert.rejects(()=>downloadBackupFile({sourceId:'test',file:{key:'root/file',name:'file',size:10},handle:target.handle,invoke:async()=>{
  if(calls++)return {data:{success:false,error:'network failed'}};
  return {data:{success:true,content_base64:'YWJj',etag:'v1',next_offset:3,total:10,eof:false,compressed:false}};
 }}),/network failed/);
 assert.equal(target.closed,false);assert.equal(target.aborted,true);
});
test('large downloads require a disk-backed destination',async()=>{
 await assert.rejects(()=>downloadBackupFile({file:{size:65*1024*1024},invoke:async()=>{throw new Error('must not call')}}),/Chrome/);
});
test('restore paths preserve hierarchy and reject traversal',()=>{
 assert.deepEqual(safeRestoreSegments('root/user/folder/file.gz.enc','root/'),['user','folder','file']);
 assert.deepEqual(safeRestoreSegments('root/user/a:b.txt','root/'),['user','a_b.txt']);
 assert.throws(()=>safeRestoreSegments('root/../file','root/'));
 assert.throws(()=>safeRestoreSegments('other/file','root/'));
 assert.deepEqual(safeRestoreSegments('root/CON','root/'),['_CON']);
});
test('snapshot restore keeps the logical path but downloads the deduplicated physical object',async()=>{
 const target=sink();let requested;
 const file={
  key:'saas/onedrive/tenant/snapshot-1/user/Docs/report.txt',
  object_key:'saas/onedrive/tenant/_objects/source/item/version.txt.enc',
  name:'report.txt',size:3
 };
 await downloadBackupFile({sourceId:'source',file,handle:target.handle,invoke:async body=>{
  requested=body.object_key;
  return {data:{success:true,content_base64:'YWJj',etag:'v1',next_offset:3,total:3,eof:true,compressed:false}};
 }});
 assert.equal(requested,file.object_key);
 assert.deepEqual(safeRestoreSegments(file.key,'saas/onedrive/tenant/snapshot-1/'),['user','Docs','report.txt']);
 assert.equal(Buffer.concat(target.chunks).toString(),'abc');
});
