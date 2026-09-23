import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Database, CheckCircle, XCircle, Loader2, HardDrive } from "lucide-react";
import { useDemoFilter } from "@/contexts/DemoModeContext";

export default function DashboardBackupWidget() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const demoFilter = useDemoFilter();

  useEffect(() => {
    const load = async () => {
      try {
        const [history, jobs, connections, sources] = await Promise.all([
          base44.entities.BackupHistory.filter(demoFilter, "-started_at", 20),
          base44.entities.BackupJob.filter(demoFilter, "-created_date", 50),
          base44.entities.StorageConnection.filter(demoFilter, "-updated_date", 100),
          base44.entities.SaaSSource.filter(demoFilter, "-updated_date", 100),
        ]);

        const success = history.filter(h => h.status === "success").length;
        const failed = history.filter(h => h.status === "failed").length;
        const partial = history.filter(h => h.status === "partial").length;
        const running = history.filter(h => h.status === "running").length;
        const completed = success + failed + partial;
        const successRate = completed > 0
          ? Math.round((success / completed) * 100)
          : 0;

        // Mesma fonte de verdade do módulo Backup: uso real medido por conexão.
        // Não somar SaaSSource.storage_used_mb aqui, pois já está dentro do bucket
        // e causaria dupla contagem.
        const totalSizeGb = connections
          .filter(c => c.status === "connected")
          .reduce((sum, c) => sum + Number(c.storage_used_gb || 0), 0)
          .toFixed(1);

        setData({
          success, failed, partial, running, successRate,
          totalSizeGb,
          activeJobs: jobs.filter(j => j.status === "active").length + sources.filter(s => s.status === "connected").length,
        });
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    load();
    const unsub = base44.entities.BackupHistory.subscribe(load);
    return unsub;
  }, [JSON.stringify(demoFilter)]);

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center gap-2 mb-4">
        <Database className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-heading font-bold text-foreground">Status de Backups</h3>
      </div>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-foreground/30" /></div>
      ) : !data ? (
        <div className="text-center py-6 text-sm text-foreground/50">Erro ao carregar backups.</div>
      ) : (
        <>
          <div className="flex items-baseline gap-2 mb-3">
            <span className="text-3xl font-heading font-bold text-foreground">{data.successRate}%</span>
            <span className="text-xs text-foreground/50">taxa de sucesso</span>
          </div>
          <div className="w-full h-2 rounded-full bg-secondary overflow-hidden mb-4">
            <div
              className={`h-full rounded-full transition-all ${data.successRate >= 80 ? "bg-green-500" : data.successRate >= 50 ? "bg-amber-500" : "bg-red-500"}`}
              style={{ width: `${data.successRate}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            <div className="text-center rounded-lg border border-border p-2">
              <CheckCircle className="w-4 h-4 text-green-500 mx-auto mb-1" />
              <div className="text-lg font-heading font-bold text-foreground">{data.success}</div>
              <div className="text-[10px] text-foreground/50">Sucesso</div>
            </div>
            <div className="text-center rounded-lg border border-border p-2">
              <XCircle className="w-4 h-4 text-red-500 mx-auto mb-1" />
              <div className="text-lg font-heading font-bold text-foreground">{data.failed + data.partial}</div>
              <div className="text-[10px] text-foreground/50">Falha/Pend.</div>
            </div>
            <div className="text-center rounded-lg border border-border p-2">
              <Loader2 className="w-4 h-4 text-blue-500 mx-auto mb-1" />
              <div className="text-lg font-heading font-bold text-foreground">{data.running}</div>
              <div className="text-[10px] text-foreground/50">Rodando</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-foreground/50">
            <HardDrive className="w-3.5 h-3.5" />
            <span>{data.totalSizeGb} GB armazenados</span>
            <span>·</span>
            <span>{data.activeJobs} jobs ativos</span>
          </div>
        </>
      )}
    </div>
  );
}