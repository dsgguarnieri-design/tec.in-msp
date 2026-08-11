export const ASSET_HEARTBEAT_TIMEOUT_MS = 2 * 60 * 1000;
const WARNING_THRESHOLD_PCT = 85;

export function getEffectiveAssetStatus(asset, now = Date.now()) {
  if (asset?.last_seen_at) {
    const lastSeen = new Date(asset.last_seen_at).getTime();
    if (Number.isFinite(lastSeen)) {
      const isOnline = now - lastSeen <= ASSET_HEARTBEAT_TIMEOUT_MS;
      if (isOnline) {
        // Respeita status warning explicito (setado pelo admin ou agente)
        if (asset.status === "warning") return "warning";
        // Detecta warning por CPU/RAM alto em coleta recente
        if (asset.registered_by_agent && asset.performance_collected_at) {
          const perfTime = new Date(asset.performance_collected_at).getTime();
          if (Number.isFinite(perfTime) && now - perfTime <= ASSET_HEARTBEAT_TIMEOUT_MS) {
            const cpuHigh = typeof asset.cpu_usage_pct === "number" && asset.cpu_usage_pct >= WARNING_THRESHOLD_PCT;
            const ramHigh = typeof asset.memory_usage_pct === "number" && asset.memory_usage_pct >= WARNING_THRESHOLD_PCT;
            if (cpuHigh || ramHigh) return "warning";
          }
        }
        return "online";
      }
      return "offline";
    }
  }
  if (!asset?.registered_by_agent) return asset?.status || "offline";
  return asset?.status === "warning" ? "warning" : "offline";
}