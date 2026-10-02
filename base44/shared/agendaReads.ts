const reads = new Map();
export function isAgendaRateLimit(cause) {
  return cause?.status === 429 || cause?.response?.status === 429 || /rate limit|too many requests|429/i.test(String(cause?.response?.data?.error || cause?.message || cause));
}
export function invalidateAgendaReads() { reads.clear(); }
export async function cachedAgendaRead(key, operation) {
  const now = Date.now();
  for (const [name, value] of reads) if (value.expires <= now) reads.delete(name);
  const cached = reads.get(key);
  if (cached) return cached.promise;
  if (reads.size >= 32) reads.delete(reads.keys().next().value);
  const item = { expires: now + (key === 'holidays' ? 30000 : 5000), promise: null };
  item.promise = (async () => {
    for (let attempt = 0; ; attempt++) {
      try { return await operation(); }
      catch (cause) {
        if (!isAgendaRateLimit(cause) || attempt >= 2) throw cause;
        await new Promise(resolve => setTimeout(resolve, 1000 * (2 ** attempt)));
      }
    }
  })();
  reads.set(key, item);
  try { return await item.promise; }
  catch (cause) { if (reads.get(key) === item) reads.delete(key); throw cause; }
}
