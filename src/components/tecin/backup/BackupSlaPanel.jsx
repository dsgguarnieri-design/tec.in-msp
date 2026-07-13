import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { CheckCircle, XCircle, AlertTriangle, Clock, Activity, TrendingUp, Loader } from "lucide-react";

export default function BackupSlaPanel() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      const result = await base44.functions.invoke("getBackupSlaReport", {});
      if (result.data?.success) setData(result.data);
    } catch (err) {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadReport(); }, [loadReport]);

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader className="w-6 h-6 text-primary animate-spin" />
      </div>
    );
  }

  const { summary, per_client, overdue_jobs, failed_recent } = data;
  const successColor = summary.success_rate >= 90 ? "text-green-500" : summary.success_rate >= 70 ? "text-yellow-500" : "text-red-500";

  const formatDuration = (ms) => {
    if (!ms) return "—";
    const min = Math.floor(ms / 60000);
    const sec = Math.floor((ms % 60000) / 1000);
    return `${min}m ${sec}s`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "Nunca";
    return new Date(dateStr).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-foreground">Dashboard de SLA & Compliance</h2>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-lg border border-border p-4">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-foreground/50 uppercase">Taxa de Sucesso</span>
            <TrendingUp className="w-4 h-4 text-foreground/30" />
          </div>
          <p className={`text-2xl font-bold ${successColor}`}>{summary.success_rate}%</p>
          <p className="text-xs text-foreground/40">{summary.total_backups_run} execuções</p>
        </div>
        <div className="bg-white rounded-lg border border-border p-4">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-foreground/50 uppercase">Duração Média</span>
            <Clock className="w-4 h-4 text-foreground/30" />
          </div>
          <p className="text-2xl font-bold text-foreground">{formatDuration(summary.avg_duration_ms)}</p>
          <p className="text-xs text-foreground/40">por backup</p>
        </div>
        <div className="bg-white rounded-lg border border-border p-4">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-foreground/50 uppercase">Nunca Executaram</span>
            <AlertTriangle className="w-4 h-4 text-yellow-500" />
          </div>
          <p className="text-2xl font-bold text-yellow-500">{summary.never_ran_jobs}</p>
          <p className="text-xs text-foreground/40">de {summary.total_jobs} jobs</p>
        </div>
        <div className="bg-white rounded-lg border border-border p-4">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-foreground/50 uppercase">Falhas (24h)</span>
            <XCircle className="w-4 h-4 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-red-500">{summary.failed_24h}</p>
          <p className="text-xs text-foreground/40">últimas 24 horas</p>
        </div>
      </div>

      {/* Overdue jobs */}
      {overdue_jobs.length > 0 && (
        <div className="bg-white rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-yellow-500" /> Jobs Atrasados ({overdue_jobs.length})
          </h3>
          <div className="space-y-1.5">
            {overdue_jobs.slice(0, 10).map(j => (
              <div key={j.job_id} className="flex items-center justify-between text-sm py-1.5 border-b border-border/50 last:border-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-medium text-foreground truncate">{j.job_name}</span>
                  <span className="text-xs text-foreground/40">— {j.client_name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-foreground/50 capitalize">{j.schedule}</span>
                  <span className="text-xs text-foreground/40">{formatDate(j.last_run_at)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Per-client table */}
      <div className="bg-white rounded-lg border border-border overflow-hidden">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">Métricas por Cliente</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50 text-foreground/60 text-xs">
              <tr>
                <th className="text-left px-4 py-2 font-medium">Cliente</th>
                <th className="text-left px-4 py-2 font-medium">Jobs</th>
                <th className="text-left px-4 py-2 font-medium">Ativos</th>
                <th className="text-left px-4 py-2 font-medium">Nunca</th>
                <th className="text-left px-4 py-2 font-medium">Backups</th>
                <th className="text-left px-4 py-2 font-medium">Sucesso</th>
                <th className="text-left px-4 py-2 font-medium">Última</th>
              </tr>
            </thead>
            <tbody>
              {per_client.map(cs => (
                <tr key={cs.client_id} className="border-t border-border hover:bg-secondary/30">
                  <td className="px-4 py-2 text-foreground font-medium">{cs.client_name}</td>
                  <td className="px-4 py-2 text-foreground/60">{cs.total_jobs}</td>
                  <td className="px-4 py-2 text-foreground/60">{cs.active_jobs}</td>
                  <td className="px-4 py-2 text-foreground/60">{cs.never_ran > 0 ? <span className="text-yellow-500 font-medium">{cs.never_ran}</span> : "—"}</td>
                  <td className="px-4 py-2 text-foreground/60">{cs.total_count}</td>
                  <td className="px-4 py-2">
                    <span className={`font-medium ${cs.success_rate >= 90 ? "text-green-500" : cs.success_rate >= 70 ? "text-yellow-500" : "text-red-500"}`}>
                      {cs.success_rate}%
                    </span>
                  </td>
                  <td className="px-4 py-2 text-foreground/50 text-xs">{formatDate(cs.last_run_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent failures */}
      {failed_recent.length > 0 && (
        <div className="bg-white rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-1.5">
            <XCircle className="w-4 h-4 text-red-500" /> Falhas Recentes (24h)
          </h3>
          <div className="space-y-1.5">
            {failed_recent.map(f => (
              <div key={f.history_id} className="flex items-center justify-between text-sm py-1.5 border-b border-border/50 last:border-0">
                <div className="min-w-0">
                  <span className="font-medium text-foreground">{f.job_name}</span>
                  <span className="text-xs text-foreground/40 ml-2">{f.client_name} — {f.hostname}</span>
                </div>
                <span className="text-xs text-red-500/70 truncate max-w-xs">{f.error}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}