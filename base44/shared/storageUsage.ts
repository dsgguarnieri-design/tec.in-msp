import { s3BucketUsageBytes } from './s3Crypto.ts';

const inFlight = new Map();
export function measureStorageUsage(entities, conn) {
  if (inFlight.has(conn.id)) return inFlight.get(conn.id);
  const promise = (async () => {
    const bytes = await s3BucketUsageBytes(conn.endpoint || '', conn.region || '', conn.bucket || '', conn.access_key_id || '', conn.secret_access_key || '', '');
    if (!Number.isFinite(bytes) || bytes < 0) throw new Error('Medição de armazenamento inválida');
    const update = { storage_used_gb: bytes / (1024 ** 3), storage_usage_updated_at: new Date().toISOString() };
    // Never report success or replace the last measurement if persistence failed.
    await entities.StorageConnection.update(conn.id, update);
    return { id: conn.id, ...update };
  })();
  inFlight.set(conn.id, promise);
  return promise.finally(() => { if (inFlight.get(conn.id) === promise) inFlight.delete(conn.id); });
}
