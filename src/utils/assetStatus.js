export const ASSET_HEARTBEAT_TIMEOUT_MS = 2 * 60 * 1000;

export function getEffectiveAssetStatus(asset, now = Date.now()) {
  if (asset?.last_seen_at) {
    const lastSeen = new Date(asset.last_seen_at).getTime();
    if (Number.isFinite(lastSeen)) {
      return now - lastSeen <= ASSET_HEARTBEAT_TIMEOUT_MS ? "online" : "offline";
    }
  }
  if (!asset?.registered_by_agent) return asset?.status || "offline";
  return asset?.status === "warning" ? "warning" : "offline";
}
