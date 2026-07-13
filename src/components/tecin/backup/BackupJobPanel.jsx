import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Plus, HardDrive, Pause, Play, Trash2, Clock, Shield } from "lucide-react";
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

export default function BackupJobPanel({ jobs, clients, connections, assets, onDataChange }) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);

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
        <Button onClick={() => setShowAdd(true)} size="sm">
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
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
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
      <AddBackupJobDialog open={showAdd} onOpenChange={setShowAdd} clients={clients} connections={connections} assets={assets} onCreated={onDataChange} />
    </div>
  );
}