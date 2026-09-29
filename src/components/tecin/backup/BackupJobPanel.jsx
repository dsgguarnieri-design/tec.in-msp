import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Plus, HardDrive, Pause, Play, Trash2, Clock, Shield, Zap, Loader, Pencil, Server, Wifi, WifiOff } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import AddBackupJobDialog from "./AddBackupJobDialog";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const STATUS_STYLES = { active: "text-green-600 bg-green-50", paused: "text-yellow-600 bg-yellow-50", error: "text-red-600 bg-red-50" };
const LAST_RUN_STYLES = { success: "text-green-600 bg-green-50", partial: "text-orange-600 bg-orange-50", failed: "text-red-600 bg-red-50", running: "text-blue-600 bg-blue-50", cancelled: "text-gray-600 bg-gray-50", never: "text-foreground/40 bg-secondary" };

const list = values => values.length <= 1 ? (values[0] || "") : `${values.slice(0, -1).join(", ")} e ${values.at(-1)}`;
const times = job => Array.isArray(job.run_at_times) && job.run_at_times.length ? job.run_at_times : ["02:00"];
function scheduleLabel(job) {
  const timeLabel = list(times(job));
  if (job.schedule === "daily") return `Diário às ${timeLabel}`;
  if (job.schedule === "weekly") return `${list((job.days_of_week?.length ? job.days_of_week : [1]).map(day => WEEKDAYS[day]))} às ${timeLabel}`;
  if (job.schedule === "monthly") return `Dias ${list((job.days_of_month?.length ? job.days_of_month : [1]).map(String))} às ${timeLabel}`;
  if (job.schedule === "hourly") return "Legado: a cada hora";
  if (job.schedule === "every_6h") return "Legado: a cada 6 horas";
  return job.schedule;
}
const isOnline = asset => asset?.registered_by_agent === true && asset.last_seen_at && new Date(asset.last_seen_at).getTime() > Date.now() - 10 * 60 * 1000;

export default function BackupJobPanel({ jobs, clients, connections, assets, onDataChange }) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [runningJobIds, setRunningJobIds] = useState([]);
  const [deletingJobIds, setDeletingJobIds] = useState([]);

  const handleToggle = async job => {
    const status = job.status === "active" ? "paused" : "active";
    try {
      await base44.entities.BackupJob.update(job.id, { status, next_run_at: null });
      toast({ title: `Job ${status === "active" ? "ativado" : "pausado"}` });
      onDataChange();
    } catch (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); }
  };

  const handleDelete = async job => {
    if (!confirm(`Excluir "${job.job_name}" e remover suas cópias do Wasabi?`)) return;
    setDeletingJobIds(current => [...current, job.id]);
    try {
      const response = await base44.functions.invoke("deleteBackupJob", { job_id: job.id });
      if (!response.data?.success) throw new Error(response.data?.error || "Falha ao excluir o job");
      toast({ title: "Job e cópias removidos", description: `${response.data.objects_deleted || 0} objeto(s) apagado(s) do Wasabi.` });
      onDataChange();
    } catch (error) { toast({ title: "Exclusão não concluída", description: error.response?.data?.error || error.message, variant: "destructive" }); }
    finally { setDeletingJobIds(current => current.filter(id => id !== job.id)); }
  };

  const handleRunNow = async job => {
    if (job.last_run_status === "running" || runningJobIds.includes(job.id)) return;
    setRunningJobIds(current => [...current, job.id]);
    try {
      const response = await base44.functions.invoke("dispatchBackupJobs", { job_id: job.id });
      if (response.data?.dispatched > 0) toast({ title: "Backup iniciado", description: "A tarefa foi entregue ao Sentix Agent da máquina." });
      else toast({ title: "Backup não iniciado", description: response.data?.details?.skipped?.[0]?.reason || response.data?.error || "Job indisponível", variant: "destructive" });
      onDataChange();
    } catch (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); }
    finally { setRunningJobIds(current => current.filter(id => id !== job.id)); }
  };

  const clientName = id => clients.find(client => client.id === id)?.name || "—";
  const storageName = id => connections.find(connection => connection.id === id)?.display_name || "—";
  const formatSize = mb => !mb ? "0 MB" : mb < 1024 ? `${mb.toFixed(0)} MB` : `${(mb / 1024).toFixed(1)} GB`;
  const formatDate = value => value ? new Date(value).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "Nunca";

  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div><h2 className="text-lg font-semibold text-foreground">Jobs de Backup Local</h2><p className="text-xs text-foreground/50">Pastas de servidores e compartilhamentos, executadas pelo Sentix Agent.</p></div>
        <Button onClick={() => { setEditItem(null); setShowAdd(true); }} size="sm"><Plus className="w-4 h-4 mr-1" /> Novo Job</Button>
      </div>
      {jobs.length === 0 ? (
        <div className="text-center py-12 text-foreground/40"><HardDrive className="w-12 h-12 mx-auto mb-3 opacity-30" /><p>Nenhum job local configurado.</p><p className="text-xs mt-1">Instale o Sentix Agent na máquina antes de criar o primeiro job.</p></div>
      ) : (
        <div className="space-y-2">
          {jobs.map(job => {
            const asset = assets.find(item => item.id === job.asset_id);
            const online = isOnline(asset);
            const deleting = deletingJobIds.includes(job.id);
            return (
              <div key={job.id} className="bg-card rounded-lg border border-border p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full uppercase ${STATUS_STYLES[job.status] || ""}`}>{job.status}</span>
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1 ${online ? "text-green-700 bg-green-50" : "text-amber-700 bg-amber-50"}`}>{online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}{online ? "agente online" : "agente offline"}</span>
                      {job.encryption_enabled && <Shield className="w-3.5 h-3.5 text-green-500" />}
                      <span className="font-medium text-foreground text-sm truncate">{job.job_name}</span>
                    </div>
                    <div className="text-xs text-foreground/50 flex flex-wrap gap-x-3 gap-y-1">
                      <span>Cliente: {clientName(job.client_id)}</span><span>Storage: {storageName(job.storage_connection_id)}</span>
                      <span className="flex items-center gap-1"><Server className="w-3 h-3" /> {asset?.hostname || job.hostname || "Agente não encontrado"}</span>
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {scheduleLabel(job)}</span>
                      <span>Retenção: {job.retention_days === 0 ? "sem limpeza" : `${job.retention_days || 30} dias`}</span>
                      <span>Armazenado: {formatSize(job.total_backup_size_mb)}</span><span>Último: {formatDate(job.last_run_at)}</span>
                      {job.last_run_status && job.last_run_status !== "never" && <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full uppercase ${LAST_RUN_STYLES[job.last_run_status] || ""}`}>{job.last_run_status === "running" ? "executando" : job.last_run_status === "success" ? "ok" : job.last_run_status}</span>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button variant="outline" size="sm" onClick={() => { setEditItem(job); setShowAdd(true); }}><Pencil className="w-3.5 h-3.5" /></Button>
                    <Button size="sm" onClick={() => handleRunNow(job)} disabled={!online || job.last_run_status === "running" || runningJobIds.includes(job.id)}>{runningJobIds.includes(job.id) || job.last_run_status === "running" ? <><Loader className="w-3.5 h-3.5 mr-1 animate-spin" /> Executando</> : <><Zap className="w-3.5 h-3.5 mr-1" /> Executar</>}</Button>
                    <Button variant="outline" size="sm" onClick={() => handleToggle(job)}>{job.status === "active" ? <><Pause className="w-3.5 h-3.5 mr-1" /> Pausar</> : <><Play className="w-3.5 h-3.5 mr-1" /> Ativar</>}</Button>
                    <Button variant="outline" size="sm" onClick={() => handleDelete(job)} disabled={deleting || job.last_run_status === "running"} className="text-destructive">{deleting ? <Loader className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}</Button>
                  </div>
                </div>
                <div className="text-xs text-foreground/50 border-t pt-2 truncate" title={(job.source_paths || []).join(" • ")}>Origens: {(job.source_paths || []).join(" • ") || "nenhuma pasta configurada"}</div>
              </div>
            );
          })}
        </div>
      )}
      <AddBackupJobDialog key={editItem?.id || "new"} open={showAdd} onOpenChange={value => { setShowAdd(value); if (!value) setEditItem(null); }} clients={clients} connections={connections} assets={assets} onCreated={onDataChange} editItem={editItem} />
    </div>
  );
}

