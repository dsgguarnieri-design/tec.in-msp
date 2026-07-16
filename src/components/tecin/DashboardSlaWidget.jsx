import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { AlertTriangle, CheckCircle, Clock, Loader2 } from "lucide-react";

const SLA_THRESHOLDS = {
  "Crítica": 1 * 3600000,
  "Alta": 4 * 3600000,
  "Média": 24 * 3600000,
  "Baixa": Infinity,
};

const PRIORITY_CONFIG = {
  "Baixa": "bg-slate-100 text-slate-600",
  "Média": "bg-blue-100 text-blue-700",
  "Alta": "bg-orange-100 text-orange-700",
  "Crítica": "bg-red-100 text-red-700",
};

export default function DashboardSlaWidget() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [openTix, inProgressTix, reopenedTix] = await Promise.all([
          base44.entities.SupportTicket.filter({ status: "open" }, "-created_date", 100),
          base44.entities.SupportTicket.filter({ status: "in_progress" }, "-created_date", 100),
          base44.entities.SupportTicket.filter({ status: "reopened" }, "-created_date", 100),
        ]);
        const tickets = [...openTix, ...inProgressTix, ...reopenedTix];

        const isOverSLA = (t) => {
          const threshold = SLA_THRESHOLDS[t.priority] || Infinity;
          return (Date.now() - new Date(t.created_date).getTime()) > threshold;
        };

        const overSLACount = tickets.filter(isOverSLA).length;
        const compliance = tickets.length > 0
          ? Math.round(((tickets.length - overSLACount) / tickets.length) * 100)
          : 100;

        const byPriority = {};
        ["Crítica", "Alta", "Média", "Baixa"].forEach(p => {
          byPriority[p] = tickets.filter(t => t.priority === p).length;
        });

        setData({ total: tickets.length, overSLA: overSLACount, compliance, byPriority });
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    load();
    // No realtime subscription — ServiceQueuePanel already subscribes to
    // SupportTicket changes; duplicating triggers cascading API reloads.
  }, []);

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center gap-2 mb-4">
        <Clock className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-heading font-bold text-foreground">SLA de Chamados</h3>
      </div>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-foreground/30" /></div>
      ) : (
        <>
          <div className="flex items-baseline gap-2 mb-3">
            <span className="text-3xl font-heading font-bold text-foreground">{data.compliance}%</span>
            <span className="text-xs text-foreground/50">conformidade</span>
          </div>
          <div className="w-full h-2 rounded-full bg-secondary overflow-hidden mb-4">
            <div
              className={`h-full rounded-full transition-all ${data.compliance >= 80 ? "bg-green-500" : data.compliance >= 50 ? "bg-amber-500" : "bg-red-500"}`}
              style={{ width: `${data.compliance}%` }}
            />
          </div>
          <div className="flex items-center gap-2 mb-3">
            {data.overSLA > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-red-50 text-red-600 font-semibold">
                <AlertTriangle className="w-3 h-3" />
                {data.overSLA} SLA excedido{data.overSLA > 1 ? "s" : ""}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-green-50 text-green-600 font-semibold">
                <CheckCircle className="w-3 h-3" />
                Dentro do SLA
              </span>
            )}
            <span className="text-xs text-foreground/50 ml-auto">{data.total} ativos</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(data.byPriority).map(([priority, count]) => (
              <span key={priority} className={`text-xs px-2 py-1 rounded-md font-medium ${PRIORITY_CONFIG[priority]}`}>
                {priority}: {count}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}