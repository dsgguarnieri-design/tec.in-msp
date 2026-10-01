import { createHash, createDecipheriv } from 'node:crypto';

export const MAX_LOCAL_RANGE = 4 * 1024 * 1024 - 32;

export function localZipRange(offset, length, encrypted) {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 1 || length > MAX_LOCAL_RANGE || !Number.isSafeInteger(offset + length))
    throw new Error('Intervalo de restauração inválido');
  if (!encrypted) return { start: offset, end: offset + length - 1 };
  // One preceding block is the IV, including the first block of the stored object.
  const block = Math.floor(offset / 16) * 16;
  return { start: block, end: 16 + Math.ceil((offset + length) / 16) * 16 - 1 };
}

export function decryptLocalZipRange(bytes, offset, length, password) {
  const data = Buffer.from(bytes);
  if (!password || data.length < 32 || data.length % 16 !== 0) throw new Error('Bloco AES inválido');
  const decipher = createDecipheriv('aes-256-cbc', createHash('sha256').update(password, 'utf8').digest(), data.subarray(0, 16));
  decipher.setAutoPadding(false);
  const plaintext = Buffer.concat([decipher.update(data.subarray(16)), decipher.final()]);
  const skip = offset % 16;
  if (skip + length > plaintext.length) throw new Error('Bloco incompleto');
  return plaintext.subarray(skip, skip + length);
}

export function localZipSize(tail, total, password) {
  if (!Number.isSafeInteger(total) || total < 32 || total % 16 !== 0) throw new Error('Backup AES inválido');
  const last = decryptLocalZipRange(tail, 0, 16, password);
  const padding = last[15];
  if (padding < 1 || padding > 16 || !last.subarray(16 - padding).every(value => value === padding))
    throw new Error('Senha incorreta ou backup corrompido');
  return total - 16 - padding;
}
