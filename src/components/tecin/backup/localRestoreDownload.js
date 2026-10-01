import { Reader, ZipReader } from '@zip.js/zip.js';

import {originToRestorePath, inferLegacyOrigin} from './localOriginPaths.js';
const MAX_RANGE = 4 * 1024 * 1024 - 32;
export function safeLocalRestorePath(path) {
  const parts = path.replace(/\\/g, '/').split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || /[<>:"|?*\u0000-\u001f]/.test(part) || /[. ]$/.test(part) || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(part)))
    throw new Error('Caminho inseguro no backup: ' + path);
  return parts;
}

export async function openLocalBackup(invoke, historyId, password, signal) {
  const call = async data => {
    for (let attempt=0; ; attempt++) {
      if (signal?.aborted) throw new DOMException('Operação cancelada', 'AbortError');
      try {
        const response = await invoke({history_id:historyId,password,...data},{signal});
        if (signal?.aborted) throw new DOMException('Operação cancelada', 'AbortError');
        if (!response.data?.success) { const error = new Error(response.data?.error || 'Falha ao ler o backup'); if (/rate limit|too many requests|429/i.test(error.message)) error.response={status:429}; throw error; }
        return response.data;
      } catch(error) {
        if (attempt >= 3 || error.response?.status !== 429 || signal?.aborted) throw error;
        await new Promise(resolve => setTimeout(resolve, Math.max(Number(error.response?.headers?.['retry-after'] || 0)*1000, (attempt + 1) * 2000)));
      }
    }
  };
  const meta = await call({action:'metadata'});
  if (meta.format === 'sentix-local-v2') {
    if (!Array.isArray(meta.files) || !meta.files.length) throw new Error('Catálogo vazio');
    const seen = new Set();
    const entries = meta.files.map(file => {
      const originalPath = file.source_path || inferLegacyOrigin(file.path,meta.source_paths);
      const visiblePath = originToRestorePath(originalPath) || file.path;
      safeLocalRestorePath(visiblePath);
      const key=visiblePath.toLowerCase();
      if(seen.has(key))throw new Error('Caminho duplicado no catálogo');
      seen.add(key);
      return {
        filename:visiblePath,originalPath,uncompressedSize:file.size,lastModDate:new Date(file.modified_at),
        async getData(writer,options) {
          const archive = await openLocalBackup(
            (data,requestOptions)=>invoke({...data,object_key:file.object_key},requestOptions),
            historyId,password,signal
          );
          try {
            if(archive.entries.length!==1 || archive.entries[0].uncompressedSize!==file.size)throw new Error('Conteúdo divergente do catálogo');
            return await archive.entries[0].getData(writer,options);
          } finally { await archive.reader.close(); }
        }
      };
    });
    return {reader:{async close(){}},entries};
  }
  if (!Number.isSafeInteger(meta.size) || meta.size < 22 || !meta.etag) throw new Error('Catálogo inválido');
  const fetchBytes = async (offset,length) => {
    const data = await call({action:'range',offset,length,etag:meta.etag});
    if (data.etag !== meta.etag) throw new Error('A cópia mudou durante a restauração');
    const block = data.bytes instanceof Uint8Array ? data.bytes : Uint8Array.from(atob(data.content_base64),c=>c.charCodeAt(0));
    if (block.length !== length) throw new Error('Bloco incompleto');
    return block;
  };
  class BackupReader extends Reader {
    constructor() { super(); this.blocks = new Map(); }
    async init() { await super.init(); this.size = meta.size; }
    chunk(offset) {
      if (this.blocks.has(offset)) return this.blocks.get(offset);
      // Three bounded blocks: current block plus two read-ahead requests.
      if (this.blocks.size >= 3) this.blocks.delete(this.blocks.keys().next().value);
      const promise = fetchBytes(offset,Math.min(MAX_RANGE,meta.size-offset));
      promise.catch(()=>{}); // Prefetch failures are raised when the block is consumed.
      this.blocks.set(offset,promise);
      return promise;
    }
    async readUint8Array(offset,length) {
      if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > meta.size) throw new Error('Intervalo fora da cópia');
      // Catalogue and headers stay exact: do not fetch file bodies just to list names.
      if (length <= 65557) return length ? fetchBytes(offset,length) : new Uint8Array();
      const bytes = new Uint8Array(length);
      for (let consumed=0;consumed<length;) {
        const position = offset+consumed;
        const chunkOffset = Math.floor(position/MAX_RANGE)*MAX_RANGE;
        const current = this.chunk(chunkOffset);
        for (let ahead=1;ahead<=2;ahead++) {
          const next=chunkOffset+ahead*MAX_RANGE;
          if (next<meta.size) this.chunk(next);
        }
        const block=await current;
        const skip=position-chunkOffset,count=Math.min(block.length-skip,length-consumed);
        bytes.set(block.subarray(skip,skip+count),consumed); consumed+=count;
      }
      return bytes;
    }
  }
  const reader = new ZipReader(new BackupReader(), {useWebWorkers:false, chunkSize:MAX_RANGE});
  try {
    const entries = (await reader.getEntries()).filter(entry => !entry.directory);
    for (const entry of entries) safeLocalRestorePath(entry.filename);
    const seen = new Set();
    for (const entry of entries) {
      const normalized = entry.filename.toLocaleLowerCase();
      if (seen.has(normalized)) throw new Error('O backup contém caminhos duplicados');
      seen.add(normalized);
    }
    return {reader,entries};
  } catch(error) { await reader.close(); throw error; }
}

export async function restoreLocalEntries(entries, directory, signal, onProgress) {
  // A fresh subfolder ensures existing user files are never overwritten.
  let destination, folderName;
  for (let attempt=0;attempt<5;attempt++) {
    folderName = 'Sentix-Restore-' + new Date().toISOString().replace(/[:.]/g,'-') + '-' + crypto.randomUUID().slice(0,8);
    try { await directory.getDirectoryHandle(folderName); } catch(error) {
      if (error.name !== 'NotFoundError') throw error;
      destination = await directory.getDirectoryHandle(folderName,{create:true}); break;
    }
  }
  if (!destination) throw new Error('Não foi possível criar uma pasta segura para restauração');
  const total = entries.reduce((sum,entry)=>sum+entry.uncompressedSize,0);
  let completed = 0;
  for (const entry of entries) {
    if (signal?.aborted) throw new DOMException('Restauração cancelada', 'AbortError');
    const parts = safeLocalRestorePath(entry.filename);
    if (parts.length === 1) {
      const originalName = parts[0].replace(/^origem_\d+_/, '');
      // Old snapshots prefix individual sources; remove it only if names remain unique.
      const matches = entries.filter(other => other.filename.replace(/^origem_\d+_/, '').toLowerCase() === originalName.toLowerCase());
      if (matches.length === 1) parts[0] = safeLocalRestorePath(originalName)[0];
    }
    let target = destination;
    for (const part of parts.slice(0,-1)) target = await target.getDirectoryHandle(part,{create:true});
    const handle = await target.getFileHandle(parts.at(-1),{create:true});
    const writable = await handle.createWritable();
    try {
      await entry.getData(writable,{signal,checkSignature:true,useWebWorkers:false,chunkSize:MAX_RANGE,
        onprogress: loaded => onProgress?.(completed+loaded,total,entry.filename)});
    } catch(error) {
      await writable.abort().catch(()=>{});
      // Remove only the incomplete file inside the newly created restore folder.
      await target.removeEntry(parts.at(-1)).catch(()=>{});
      throw error;
    }
    completed += entry.uncompressedSize;
    onProgress?.(completed,total,entry.filename);
  }
  return folderName;
}
