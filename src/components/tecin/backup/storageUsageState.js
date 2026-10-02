export function mergeStorageUsage(connections, measurements) {
  const updates = new Map(measurements.map(row => [row.id, row]));
  return connections.map(conn => {
    const row = updates.get(conn.id);
    if (!row || !Number.isFinite(row.storage_used_gb) || row.storage_used_gb < 0) return conn;
    const measured = Date.parse(row.storage_usage_updated_at || '');
    const previous = Date.parse(conn.storage_usage_updated_at || '');
    if (!Number.isFinite(measured) || (Number.isFinite(previous) && previous > measured)) return conn;
    return { ...conn, storage_used_gb: row.storage_used_gb, storage_usage_updated_at: row.storage_usage_updated_at };
  });
}
