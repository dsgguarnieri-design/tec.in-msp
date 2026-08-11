import React, { useMemo } from "react";
import { Cpu, MemoryStick, HardDrive, HeartPulse, ChevronRight } from "lucide-react";
import { formatDateTime } from "@/utils/formatDate";

export default function AssetHealthPanel({ assets }) {
  const criticalAssets = useMemo(() => {
    return assets
      .filter(a => a.registered_by_agent && a.last_seen_at)
      .map(a => {
        const issues = [];
        if (typeof a.cpu_usage_pct === "number" && a.cpu_usage_pct >= 85) {
          issues.push({ type: "cpu", label: "CPU", value: Math.round(a.cpu_usage_pct), icon: Cpu });
        }
        if (typeof a.memory_usage_pct === "number" && a.memory_usage_pct >= 85) {
          issues.push({ type: "ram", label: "RAM", value: Math.round(a.memory_usage_pct), icon: MemoryStick });
        }
        if (Array.isArray(a.disks)) {
          a.disks.forEach(d => {
            if (d.used_pct >= 90) {
              issues.push({ type: "disk", label: `Disco ${d.name}`, value: Math.round(d.used_pct), icon: HardDrive });
            }
          });
        }
        return { asset: a, issues };
      })
      .filter(item => item.issues.length > 0)
      .sort((a, b) => {
        const maxA = Math.max(...a.issues.map(i => i.value));
        const maxB = Math.max(...b.issues.map(i => i.value));
        return maxB - maxA;
      })
      .slice(0, 10);
  }, [assets]);

  return (
    <div className="bg-card rounded-xl border border-border p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-4 shrink-0">
        <HeartPulse className="w-4 h-4 text-red-600" />
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider">Saúde dos Ativos</h3>
        {criticalAssets.length > 0 && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 font-medium">
            {criticalAssets.length}
          </span>
        )}
      </div>
      {criticalAssets.length === 0 ? (
        <p className="text-sm text-foreground/40 text-center py-8">Nenhum ativo em estado crítico.</p>
      ) : (
        <div className="space-y-2 overflow-y-auto max-h-96">
          {criticalAssets.map(({ asset, issues }) => (
            <div key={asset.id} className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-foreground truncate">{asset.hostname}</span>
                <ChevronRight className="w-4 h-4 text-foreground/30 shrink-0" />
              </div>
              <div className="flex flex-wrap gap-2">
                {issues.map((issue, i) => (
                  <span key={i} className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700">
                    <issue.icon className="w-3 h-3" />
                    {issue.label}: {issue.value}%
                  </span>
                ))}
              </div>
              {asset.performance_collected_at && (
                <p className="text-[10px] text-foreground/40 mt-1.5">Coletado em {formatDateTime(asset.performance_collected_at)}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}