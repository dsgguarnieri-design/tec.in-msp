const MEMORY_LIMIT = 64 * 1024 * 1024;
export async function downloadBackupFile({invoke,sourceId,password,file,handle,onProgress}) {
  if (!handle && file.size > MEMORY_LIMIT) throw new Error('Para arquivos grandes, use Chrome ou Edge e escolha uma pasta de destino.');
  let offset=0,etag,finished=false,cancelled=false,compressed;
  const stream = new ReadableStream({
    async pull(controller) {
      try {
        const response=await invoke({source_id:sourceId,action:'download_chunk',object_key:file.object_key || file.key,password,offset,etag});
        if(cancelled)return;
        const data=response.data;
        if(!data?.success)throw new Error(data?.error || 'Falha ao baixar bloco');
        if(offset>0 && data.etag!==etag)throw new Error('A versão do backup mudou');
        if(compressed!==undefined && compressed!==data.compressed)throw new Error('Formato inconsistente');
        compressed=data.compressed;etag=data.etag;
        if(typeof data.content_base64!=='string' || data.content_base64.length>6*1024*1024)throw new Error('Bloco inválido');
        if(!data.eof && (!Number.isSafeInteger(data.next_offset)||data.next_offset<=offset))throw new Error('Download sem progresso');
        const raw=atob(data.content_base64),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
        offset=data.next_offset;
        onProgress?.(Math.min(offset,data.total),data.total);
        controller.enqueue(bytes);
        if(data.eof){finished=true;controller.close();}
      } catch(error){controller.error(error);}
    },
    cancel(){cancelled=true;}
  },{highWaterMark:0});
  const storageKey=file.object_key || file.key;
  const isGzip=storageKey.replace(/\.enc$/,'').endsWith('.gz');
  if(isGzip && typeof DecompressionStream==='undefined')throw new Error('Este navegador não suporta descompressão de arquivos. Use Chrome ou Edge atualizado.');
  const readable=isGzip ? stream.pipeThrough(new DecompressionStream('gzip')) : stream;
  if(handle){
    const writable=await handle.createWritable();
    await readable.pipeTo(writable);
    if(!finished)throw new Error('Download incompleto');
    return;
  }
  const chunks=[];let size=0;
  await readable.pipeTo(new WritableStream({write(chunk){
    size+=chunk.length;
    if(size>MEMORY_LIMIT)throw new Error('Arquivo descompactado excede 64 MB. Use Chrome ou Edge e escolha uma pasta.');
    chunks.push(chunk);
  }}));
  if(!finished)throw new Error('Download incompleto');
  const url=URL.createObjectURL(new Blob(chunks));
  const anchor=document.createElement('a');
  anchor.href=url;anchor.download=file.name.replace(/\.enc$/,'').replace(/\.gz$/,'');
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

export function safeRestoreSegments(key,rootPrefix) {
  if(!key.startsWith(rootPrefix))throw new Error('Arquivo fora da cópia selecionada');
  const parts=key.slice(rootPrefix.length).split('/');
  if(parts.some(p=>!p || p==='.' || p==='..'))throw new Error('Caminho inválido');
  parts[parts.length-1]=parts.at(-1).replace(/\.enc$/,'').replace(/\.gz$/,'');
  return parts.map(p=>{
    const safe=p.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').replace(/[. ]+$/g,'');
    if(!safe || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(safe))return '_'+safe;
    return safe;
  });
}
