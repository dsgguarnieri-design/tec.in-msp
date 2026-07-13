import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Plus, HardDrive, Pause, Play, Trash2, Clock, Shield, Zap, Loader, Pencil } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import AddBackupJobDialog from "./AddBackupJobDialog";

const SCHEDULE_LABELS = {
  hourly: "A cada hora",
  every_6h: "A cada 6h",
  daily: "Diário",
  weekly: "Semanal",
  monthly: "Mensal",
};

const STATUS_STYLES = {
  active: "text-green-600 bg-green-50",
  paused: "text-yellow-600 bg-yellow-50",
  error: "text-red-600 bg-red-50",
};

const LAST_RUN_STYLES = {
  success: "text-green-600 bg-green-50",
  failed: "text-red-600 bg-red-50",
  running: "text-blue-600 bg-blue-50",
  never: "text-foreground/40 bg-secondary",
};

export default function BackupJobPanel({ jobs, clients, connections, assets, onDataChange }) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [runningJobIds, setRunningJobIds] = useState([]);

  const handleToggle = async (job) => {
    const newStatus = job.status === "active" ? "paused" : "active";
    try {
      await base44.entities.BackupJob.update(job.id, { status: newStatus });
      toast({ title: `Job ${newStatus === "active" ? "ativado" : "pausado"}` });
      onDataChange();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("Remover este job de backup?")) return;
    try {
      await base44.entities.BackupJob.delete(id);
      toast({ title: "Job removido" });
      onDataChange();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    }
  };

  const handleRunNow = async (job) => {
    if (job.last_run_status === "running" || runningJobIds.includes(job.id)) return;
    setRunningJobIds(prev => [...prev, job.id]);
    try {
      const res = await base44.functions.invoke("dispatchBackupJobs", { job_id: job.id });
      const result = res.data;
      if (result.dispatched > 0) {
        toast({ title: "Backup iniciado", description: "Tarefa enviada para o agente remoto." });
      } else {
        const reason = result.details?.skipped[0]?.reason || "Job não elegível no momento";
        toast({ title: "Backup não iniciado", description: reason, variant: "destructive" });
      }
      onDataChange();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setRunningJobIds(prev => prev.filter(id => id !== job.id));
    }
  };

  const getClientName = (clientId) => clients.find(c => c.id === clientId)?.name || "—";
  const getStorageName = (connId) => connections.find(c => c.id === connId)?.display_name || "—";

  const formatSize = (mb) => {
    if (!mb || mb === 0) return "0 MB";
    if (mb < 1024) return `${mb.toFixed(0)} MB`;
    return `${(mb / 1024).toFixed(1)} GB`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "Nunca";
    return new Date(dateStr).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground">Jobs de Backup</h2>
        <Button onClick={() => { setEditItem(null); setShowAdd(true); }} size="sm">
          <Plus className="w-4 h-4 mr-1" /> Novo Job
        </Button>
      </div>
      {jobs.length === 0 ? (
        <div className="text-center py-12 text-foreground/40">
          <HardDrive className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Nenhum job de backup configurado.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {jobs.map(job => (
            <div key={job.id} className="bg-white rounded-lg border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full uppercase ${STATUS_STYLES[job.status] || ""}`}>
                    {job.status}
                  </span>
                  {job.encryption_enabled && <Shield className="w-3.5 h-3.5 text-green-500" />}
                  <span className="font-medium text-foreground text-sm truncate">{job.job_name}</span>
                </div>
                <div className="text-xs text-foreground/50 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>Cliente: {getClientName(job.client_id)}</span>
                  <span>Storage: {getStorageName(job.storage_connection_id)}</span>
                  <span className="flex items-center gap-0.5"><Clock className="w-3 h-3" /> {SCHEDULE_LABELS[job.schedule] || job.schedule}</span>
                  <span>Tamanho: {formatSize(job.total_backup_size_mb)}</span>
                  <span>Último: {formatDate(job.last_run_at)}</span>
                  {job.last_run_status && job.last_run_status !== "never" && (
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full uppercase ${LAST_RUN_STYLES[job.last_run_status] || ""}`}>
                      {job.last_run_status === "running" ? "executando" : job.last_run_status === "success" ? "ok" : "erro"}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <Button variant="outline" size="sm" onClick={() => { setEditItem(job); setShowAdd(true); }}>
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleRunNow(job)}
                  disabled={job.last_run_status === "running" || runningJobIds.includes(job.id)}
                >
                  {runningJobIds.includes(job.id) || job.last_run_status === "running" ? (
                    <><Loader className="w-3.5 h-3.5 mr-1 animate-spin" /> Executando</>
                  ) : (
                    <><Zap className="w-3.5 h-3.5 mr-1" /> Executar</>
                  )}
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleToggle(job)}>
                  {job.status === "active" ? <><Pause className="w-3.5 h-3.5 mr-1" /> Pausar</> : <><Play className="w-3.5 h-3.5 mr-1" /> Ativar</>}
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleDelete(job.id)} className="text-destructive">
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <AddBackupJobDialog
        key={editItem?.id || "new"}
        open={showAdd}
        onOpenChange={(v) => { setShowAdd(v); if (!v) setEditItem(null); }}
        clients={clients}
        connections={connections}
        assets={assets}
        onCreated={onDataChange}
        editItem={editItem}
      />
    </div>
  );
}