import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Shield, ShieldAlert, ShieldOff, ChevronRight, Loader2 } from "lucide-react";
import { useDemoFilter } from "@/contexts/DemoModeContext";

export default function DashboardSecuritySummary() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const { pathname } = useLocation();
  const securityPath = pathname.startsWith("/m/") ? "/m/seguranca" : "/intranet/seguranca";
  const demoFilter = useDemoFilter();

  useEffect(() => {
    const load = async () => {
      try {
        const assets = await base44.entities.Asset.filter(demoFilter, "-av_last_sync", 200);
        const avAssets = assets.filter(a => a.av_endpoint_id);
        setStats({
          protected: avAssets.filter(a => a.av_protection_status === "protected").length,
          atRisk: avAssets.filter(a => a.av_protection_status === "at_risk").length,
          unprotected: avAssets.filter(a => a.av_protection_status === "unprotected").length,
          total: avAssets.length,
        });
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    load();
    const unsub = base44.entities.Asset.subscribe(load);
    return unsub;
  }, [JSON.stringify(demoFilter)]);

  const items = [
    { label: "Protegidos", value: stats?.protected ?? 0, icon: Shield, color: "text-green-600", bg: "bg-green-50" },
    { label: "Em Risco", value: stats?.atRisk ?? 0, icon: ShieldAlert, color: "text-amber-600", bg: "bg-amber-50" },
    { label: "Desprotegidos", value: stats?.unprotected ?? 0, icon: ShieldOff, color: "text-red-600", bg: "bg-red-50" },
  ];

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-heading font-bold text-foreground">Segurança de Endpoints</h3>
        </div>
        <Link to={securityPath} className="text-xs text-primary hover:underline flex items-center gap-0.5">
          Ver tudo <ChevronRight className="w-3 h-3" />
        </Link>
      </div>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-foreground/30" /></div>
      ) : (
        <div className="space-y-2">
          {items.map(item => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="flex items-center gap-3 rounded-lg border border-border p-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.bg}`}>
                  <Icon className={`w-4 h-4 ${item.color}`} />
                </div>
                <span className="text-sm font-medium text-foreground/70 flex-1">{item.label}</span>
                <span className="text-lg font-heading font-bold text-foreground">{item.value}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}