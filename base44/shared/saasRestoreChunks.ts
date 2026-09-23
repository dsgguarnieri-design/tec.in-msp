import { createHash, createDecipheriv } from 'node:crypto';

export const RESTORE_CHUNK_BYTES = 4 * 1024 * 1024;

// Formato legado: IV de 16 bytes seguido de AES-CBC/PKCS7.
// offset conta bytes de ciphertext já consumidos (ou bytes simples sem criptografia).
export function restoreRange(offset, encrypted) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset % RESTORE_CHUNK_BYTES !== 0)
    throw new Error('Offset de restauração inválido');
  return {start:offset,end:offset + RESTORE_CHUNK_BYTES + (encrypted ? 16 : 0) - 1};
}

export function decodeRestoreRange(bytes, {offset,total,encrypted,password}) {
  restoreRange(offset,encrypted);
  const data = Buffer.from(bytes);
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('Tamanho inválido');
  const final = offset + data.length === total;
  if (data.length > RESTORE_CHUNK_BYTES + (encrypted ? 16 : 0) || offset + data.length > total)
    throw new Error('Bloco de restauração inválido');
  if (!encrypted) {
    if (!final && data.length !== RESTORE_CHUNK_BYTES) throw new Error('Bloco incompleto');
    return {bytes:data,next_offset:offset+data.length,eof:final};
  }
  if (!password || total < 32 || (total - 16) % 16 !== 0 || data.length < 32 || data.length % 16 !== 0)
    throw new Error('Objeto AES-CBC inválido');
  const cipher = data.subarray(16);
  if (!final && cipher.length !== RESTORE_CHUNK_BYTES) throw new Error('Bloco cifrado incompleto');
  const key = createHash('sha256').update(password,'utf8').digest();
  const decipher = createDecipheriv('aes-256-cbc',key,data.subarray(0,16));
  decipher.setAutoPadding(final);
  return {bytes:Buffer.concat([decipher.update(cipher),decipher.final()]),next_offset:offset+cipher.length,eof:final};
}
