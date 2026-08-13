import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Monitor, CheckCircle, XCircle, AlertTriangle, Loader2 } from "lucide-react";
import { getEffectiveAssetStatus } from "@/utils/assetStatus";
import { useDemoFilter } from "@/contexts/DemoModeContext";

export default function DashboardAssetsWidget() {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusNow, setStatusNow] = useState(() => Date.now());
  const demoFilter = useDemoFilter();

  useEffect(() => {
    const load = async () => {
      try {
        setAssets(await base44.entities.Asset.filter(demoFilter, "-updated_date", 200));
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    load();
    const interval = setInterval(() => setStatusNow(Date.now()), 30000);
    // No realtime subscription — DashboardSecuritySummary already subscribes
    // to Asset changes; duplicating triggers cascading API reloads.
    return () => clearInterval(interval);
  }, [JSON.stringify(demoFilter)]);

  const data = useMemo(() => ({
    online: assets.filter((asset) => getEffectiveAssetStatus(asset, statusNow) === "online").length,
    offline: assets.filter((asset) => getEffectiveAssetStatus(asset, statusNow) === "offline").length,
    warning: assets.filter((asset) => getEffectiveAssetStatus(asset, statusNow) === "warning").length,
    total: assets.length,
  }), [assets, statusNow]);

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center gap-2 mb-4">
        <Monitor className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-heading font-bold text-foreground">Ativos de TI</h3>
      </div>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-foreground/30" /></div>
      ) : (
        <>
          <div className="flex items-baseline gap-2 mb-3">
            <span className="text-3xl font-heading font-bold text-foreground">{data.total}</span>
            <span className="text-xs text-foreground/50">ativos cadastrados</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="text-center rounded-lg border border-border p-2">
              <CheckCircle className="w-4 h-4 text-green-500 mx-auto mb-1" />
              <div className="text-lg font-heading font-bold text-foreground">{data.online}</div>
              <div className="text-[10px] text-foreground/50">Online</div>
            </div>
            <div className="text-center rounded-lg border border-border p-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 mx-auto mb-1" />
              <div className="text-lg font-heading font-bold text-foreground">{data.warning}</div>
              <div className="text-[10px] text-foreground/50">Atenção</div>
            </div>
            <div className="text-center rounded-lg border border-border p-2">
              <XCircle className="w-4 h-4 text-red-500 mx-auto mb-1" />
              <div className="text-lg font-heading font-bold text-foreground">{data.offline}</div>
              <div className="text-[10px] text-foreground/50">Offline</div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}