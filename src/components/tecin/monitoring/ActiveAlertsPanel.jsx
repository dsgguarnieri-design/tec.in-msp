import React, { useMemo } from "react";
import { Bell, ChevronRight } from "lucide-react";
import { formatDateTime } from "@/utils/formatDate";

const PRIORITY_CONFIG = {
  "Crítica": { className: "bg-red-100 text-red-700", dot: "bg-red-500" },
  "Alta": { className: "bg-amber-100 text-amber-700", dot: "bg-amber-500" },
  "Média": { className: "bg-blue-100 text-blue-700", dot: "bg-blue-500" },
  "Baixa": { className: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
};

const PRIORITY_ORDER = { "Crítica": 0, "Alta": 1, "Média": 2, "Baixa": 3 };

export default function ActiveAlertsPanel({ alerts }) {
  const triggeredAlerts = useMemo(
    () => alerts
      .filter(a => a.status === "triggered")
      .sort((a, b) => (PRIORITY_ORDER[a.priority] ?? 4) - (PRIORITY_ORDER[b.priority] ?? 4))
      .slice(0, 15),
    [alerts]
  );

  return (
    <div className="bg-card rounded-xl border border-border p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-4 shrink-0">
        <Bell className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider">Alertas Ativos</h3>
        {triggeredAlerts.length > 0 && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 font-medium">
            {triggeredAlerts.length}
          </span>
        )}
      </div>
      {triggeredAlerts.length === 0 ? (
        <p className="text-sm text-foreground/40 text-center py-8">Nenhum alerta ativo no momento.</p>
      ) : (
        <div className="space-y-2 overflow-y-auto max-h-96">
          {triggeredAlerts.map(alert => {
            const config = PRIORITY_CONFIG[alert.priority] || PRIORITY_CONFIG["Média"];
            return (
              <div key={alert.id} className="rounded-lg border border-border p-3 hover:bg-secondary/30 transition-colors">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full ${config.dot} shrink-0`} />
                    <span className="text-sm font-medium text-foreground truncate">{alert.rule_name || alert.summary || "Alerta"}</span>
                  </div>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${config.className}`}>
                    {alert.priority}
                  </span>
                </div>
                <p className="text-xs text-foreground/60 mb-1 line-clamp-2">{alert.details || alert.summary}</p>
                <div className="flex items-center gap-2 text-[10px] text-foreground/40">
                  {alert.hostname && <span className="font-medium text-foreground/60">{alert.hostname}</span>}
                  {alert.triggered_at && <span>· {formatDateTime(alert.triggered_at)}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}