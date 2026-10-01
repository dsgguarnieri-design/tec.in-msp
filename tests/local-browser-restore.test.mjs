import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createCipheriv, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ZipWriter, Uint8ArrayReader, Uint8ArrayWriter } from '@zip.js/zip.js';
import { localZipRange, decryptLocalZipRange, localZipSize, MAX_LOCAL_RANGE } from '../base44/shared/localZipRanges.ts';
import { openLocalBackup, restoreLocalEntries, safeLocalRestorePath } from '../src/components/tecin/backup/localRestoreDownload.js';

const password = 'test-only-passphrase';
function encrypt(bytes) {
  const iv=randomBytes(16), cipher=createCipheriv('aes-256-cbc',createHash('sha256').update(password).digest(),iv);
  return Buffer.concat([iv,cipher.update(bytes),cipher.final()]);
}
test('local ZIP random reads decode arbitrary AES-CBC offsets and PKCS7 sizes',()=>{
  for(const size of [1,16,17,65535,MAX_LOCAL_RANGE+43]) {
    const original=randomBytes(size), stored=encrypt(original);
    assert.equal(localZipSize(stored.subarray(-32),stored.length,password),size);
    for(const offset of [0,1,15,16,17,size-1].filter(n=>n<size)) {
      const length=Math.min(size-offset,MAX_LOCAL_RANGE);
      const range=localZipRange(offset,length,true);
      assert.ok(range.end-range.start+1<=4*1024*1024+16);
      const decoded=decryptLocalZipRange(stored.subarray(range.start,range.end+1),offset,length,password);
      assert.deepEqual(decoded,original.subarray(offset,offset+length));
    }
  }
  assert.throws(()=>localZipRange(-1,10,true));
  assert.throws(()=>localZipRange(0,MAX_LOCAL_RANGE+1,true));
  assert.throws(()=>localZipRange(0,0,false));
});
test('local restore rejects traversal, absolute paths and Windows device names',()=>{
  for(const path of ['../x','C:/x','/x','a/../x','a//x','CON.txt','a/NUL','a/x.','x\u0000y'])
    assert.throws(()=>safeLocalRestorePath(path),path);
  assert.deepEqual(safeLocalRestorePath('Docs\\relatório.pdf'),['Docs','relatório.pdf']);
});
async function fixture(encrypted) {
  const zip=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false});
  const original=randomBytes(5*1024*1024+13);
  await zip.add('Documents/large.bin',new Uint8ArrayReader(original),{level:0});
  await zip.add('root.txt',new Uint8ArrayReader(new TextEncoder().encode('root content')),{level:6});
  const plaintext=await zip.close(), stored=encrypted?encrypt(plaintext):Buffer.from(plaintext);
  const calls=[];
  const invoke=async body=>{
    calls.push(body);
    assert.equal(body.history_id,'history-test');
    if(body.action==='metadata')return {data:{success:true,size:plaintext.length,etag:'fixed-etag'}};
    assert.equal(body.etag,'fixed-etag');
    const range=localZipRange(body.offset,body.length,encrypted);
    const raw=stored.subarray(range.start,range.end+1);
    const bytes=encrypted?decryptLocalZipRange(raw,body.offset,body.length,password):raw;
    return {data:{success:true,etag:'fixed-etag',content_base64:Buffer.from(bytes).toString('base64')}};
  };
  return {original,stored,calls,invoke};
}
for(const encrypted of [false,true]) {
  test('catalog and selected streamed restore work with '+(encrypted?'encrypted':'plain')+' existing ZIP snapshots',async()=>{
    const f=await fixture(encrypted);
    const signal=new AbortController().signal;
    const archive=await openLocalBackup(f.invoke,'history-test',encrypted?password:'',signal);
    assert.equal(archive.entries.length,2);
    const compressedText = await archive.entries.find(e=>e.filename==='root.txt').getData(new Uint8ArrayWriter(),{useWebWorkers:false,checkSignature:true});
    assert.equal(new TextDecoder().decode(compressedText),'root content');
    assert.ok(f.calls.filter(c=>c.action==='range').reduce((n,c)=>n+c.length,0)<200000,'catalog must not download the entire ZIP');
    const saved=new Map();
    const directory={
      async getDirectoryHandle(name,options) { if(!options?.create)throw new DOMException('Missing','NotFoundError');return this; },
      async getFileHandle(name) { return {async createWritable() {const chunks=[];return new WritableStream({write(bytes){chunks.push(Buffer.from(bytes));},close(){saved.set(name,Buffer.concat(chunks));}});}};}
    };
    let progress=0;
    const folder=await restoreLocalEntries(archive.entries.filter(e=>e.filename==='Documents/large.bin'),directory,signal,(bytes)=>{progress=bytes;});
    assert.ok(folder.startsWith('Sentix-Restore-'));
    assert.deepEqual(saved.get('large.bin'),f.original);
    assert.equal(saved.has('root.txt'),false,'unselected entries are never restored');
    assert.equal(progress,f.original.length);
    assert.ok(f.calls.filter(c=>c.action==='range').every(c=>c.length<=MAX_LOCAL_RANGE));
    await archive.reader.close();
  });
}
test('local browser restore fails closed if the stored object changes',async()=>{
  const f=await fixture(true);
  const changed=async body=>{
    const response=await f.invoke(body);
    if(body.action==='range')response.data.etag='other-version';
    return response;
  };
  await assert.rejects(()=>openLocalBackup(changed,'history-test',password),/cópia mudou/);
});
test('restore removes an incomplete file and never writes unselected files',async()=>{
  const removed=[];
  const directory={
    async getDirectoryHandle(name,options){if(!options?.create)throw new DOMException('Missing','NotFoundError');return this;},
    async getFileHandle(){return {async createWritable(){return new WritableStream();}};},
    async removeEntry(name){removed.push(name);}
  };
  const entry={filename:'origem_2_report.pdf',uncompressedSize:10,async getData(){throw new Error('CRC failed');}};
  await assert.rejects(()=>restoreLocalEntries([entry],directory,new AbortController().signal),/CRC failed/);
  assert.deepEqual(removed,['report.pdf']);
});
test('cancelled restore cannot finish and original filenames remain readable',async()=>{
  const saved=[];
  const directory={
    async getDirectoryHandle(name,options){if(!options?.create)throw new DOMException('Missing','NotFoundError');return this;},
    async getFileHandle(name){saved.push(name);return {async createWritable(){return new WritableStream();}};}
  };
  const entry={filename:'origem_2_cpuz.exe',uncompressedSize:0,async getData(writable){const w=writable.getWriter();await w.close();}};
  await restoreLocalEntries([entry],directory,new AbortController().signal);
  assert.deepEqual(saved,['cpuz.exe']);
  const controller=new AbortController();controller.abort();
  await assert.rejects(()=>restoreLocalEntries([entry],directory,controller.signal),error=>error.name==='AbortError');
  assert.equal(saved.length,1);
});
test('local browser restore endpoint authorizes each request and never exposes storage credentials',()=>{
  const endpoint=readFileSync(new URL('../base44/functions/restoreLocalBackup/entry.ts',import.meta.url),'utf8');
  assert.ok(endpoint.includes("user.role !== 'admin'"));
  assert.ok(endpoint.includes("history.status !== 'success'"));
  assert.ok(endpoint.includes('body.password !== job.encryption_password'));
  assert.ok(endpoint.includes("history.backup_file_path"));
  assert.ok(endpoint.includes('manifest.files.find'));
  assert.ok(endpoint.includes('file.object_key === body.object_key'));
  const response=endpoint.slice(endpoint.indexOf('const parts = []'));
  assert.equal(response.includes('secret_access_key'),false);
  assert.equal(response.includes('encryption_password'),false);
});
