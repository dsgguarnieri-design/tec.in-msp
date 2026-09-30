import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Plus, HardDrive, Pause, Play, Trash2, Clock, Shield, Zap, Loader, Pencil, Server, Wifi, WifiOff, Database, CalendarClock, History, FolderOpen, Square, RotateCcw } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import AddBackupJobDialog from "./AddBackupJobDialog";
import RestoreDialog from "./RestoreDialog";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const STATUS_STYLES = { active: "text-green-700 bg-green-50 border-green-200", paused: "text-amber-700 bg-amber-50 border-amber-200", error: "text-red-700 bg-red-50 border-red-200" };
const STATUS_LABELS = { active: "Ativo", paused: "Pausado", error: "Com erro" };
const LAST_RUN_STYLES = { success: "text-green-700 bg-green-50", partial: "text-orange-700 bg-orange-50", failed: "text-red-700 bg-red-50", running: "text-blue-700 bg-blue-50", cancelled: "text-gray-700 bg-gray-100", never: "text-foreground/50 bg-secondary" };
const LAST_RUN_LABELS = { success: "Concluído", partial: "Parcial", failed: "Falhou", running: "Executando", cancelled: "Cancelado", never: "Nunca executado" };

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

export default function BackupJobPanel({ jobs, clients, connections, assets, history = [], activeTasks = [], onDataChange }) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [runningJobIds, setRunningJobIds] = useState([]);
  const [deletingJobIds, setDeletingJobIds] = useState([]);
  const [cancellingJobIds, setCancellingJobIds] = useState([]);
  const [restoreJob, setRestoreJob] = useState(null);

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
    } catch (error) {
      toast({ title: "Exclusão não concluída", description: error.response?.data?.error || error.message, variant: "destructive" });
    } finally { setDeletingJobIds(current => current.filter(id => id !== job.id)); }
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

  const handleCancel = async job => {
    if (cancellingJobIds.includes(job.id)) return;
    setCancellingJobIds(current => [...current, job.id]);
    try {
      const response = await base44.functions.invoke("cancelBackupJob", { job_id: job.id });
      if (!response.data?.success) throw new Error(response.data?.error || "Falha ao solicitar cancelamento");
      toast({ title: "Cancelamento solicitado", description: response.data.message || "O agente interromperá o backup em alguns segundos." });
      onDataChange();
    } catch (error) {
      toast({ title: "Não foi possível cancelar", description: error.response?.data?.error || error.message, variant: "destructive" });
    } finally { setCancellingJobIds(current => current.filter(id => id !== job.id)); }
  };

  const clientName = id => clients.find(client => client.id === id)?.name || "—";
  const storageName = id => connections.find(connection => connection.id === id)?.display_name || "—";
  const formatSize = mb => !mb ? "0 MB" : mb < 1024 ? `${mb.toFixed(0)} MB` : `${(mb / 1024).toFixed(1)} GB`;
  const formatDate = value => value ? new Date(value).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "Nunca";

  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div><h2 className="text-lg font-semibold text-foreground">Jobs de Backup Local</h2><p className="text-xs text-foreground/50">Pastas, arquivos e compartilhamentos protegidos pelo Sentix Agent.</p></div>
        <Button onClick={() => { setEditItem(null); setShowAdd(true); }} size="sm"><Plus className="w-4 h-4 mr-1" /> Novo Job</Button>
      </div>
      {jobs.length === 0 ? (
        <div className="text-center py-12 text-foreground/40"><HardDrive className="w-12 h-12 mx-auto mb-3 opacity-30" /><p>Nenhum job local configurado.</p><p className="text-xs mt-1">Instale o Sentix Agent na máquina antes de criar o primeiro job.</p></div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {jobs.map(job => {
            const asset = assets.find(item => item.id === job.asset_id);
            const online = isOnline(asset);
            const deleting = deletingJobIds.includes(job.id);
            const activeTask = activeTasks.find(task => task.backup_job_id === job.id);
            const cancelling = cancellingJobIds.includes(job.id) || activeTask?.status === "cancel_requested";
            const running = runningJobIds.includes(job.id) || job.last_run_status === "running" || Boolean(activeTask);
            const sources = job.source_paths || [];
            const restoreVersions = history.filter(item => item.backup_job_id === job.id && item.status === "success" && item.backup_file_path && item.run_type !== "restore");
            return (
              <article key={job.id} className="bg-card rounded-xl border border-border overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div className="p-4 border-b border-border bg-gradient-to-r from-secondary/35 to-transparent">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0"><div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0"><HardDrive className="w-5 h-5 text-primary" /></div><div className="min-w-0"><h3 className="font-semibold text-foreground truncate">{job.job_name}</h3><div className="mt-1 flex items-center gap-2 text-xs text-foreground/50 min-w-0"><Server className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{asset?.hostname || job.hostname || "Agente não encontrado"}</span><span>•</span><span className="truncate">{clientName(job.client_id)}</span></div></div></div>
                    <div className="flex flex-wrap justify-end gap-1.5 shrink-0">
                      <span className={`text-[10px] font-semibold px-2 py-1 rounded-full border uppercase ${STATUS_STYLES[job.status] || "text-foreground/60 bg-secondary border-border"}`}>{STATUS_LABELS[job.status] || job.status}</span>
                      <span className={`text-[10px] font-semibold px-2 py-1 rounded-full flex items-center gap-1 ${online ? "text-green-700 bg-green-50" : "text-amber-700 bg-amber-50"}`}>{online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}{online ? "Online" : "Offline"}</span>
                      {job.encryption_enabled && <span className="text-[10px] font-semibold px-2 py-1 rounded-full text-emerald-700 bg-emerald-50 flex items-center gap-1"><Shield className="w-3 h-3" /> AES-256</span>}
                    </div>
                  </div>
                </div>
                <div className="p-4 space-y-4">
                  <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
                    <div className="rounded-lg bg-secondary/35 p-2.5"><div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-foreground/40 mb-1"><CalendarClock className="w-3 h-3" /> Agendamento</div><p className="text-xs font-medium text-foreground leading-snug">{scheduleLabel(job)}</p></div>
                    <div className="rounded-lg bg-secondary/35 p-2.5"><div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-foreground/40 mb-1"><Clock className="w-3 h-3" /> Retenção</div><p className="text-xs font-medium text-foreground">{job.retention_days === 0 ? "Sem limpeza" : `${job.retention_days || 30} dias`}</p></div>
                    <div className="rounded-lg bg-secondary/35 p-2.5"><div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-foreground/40 mb-1"><Database className="w-3 h-3" /> Armazenado</div><p className="text-xs font-medium text-foreground">{formatSize(job.total_backup_size_mb)}</p></div>
                    <div className="rounded-lg bg-secondary/35 p-2.5"><div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-foreground/40 mb-1"><History className="w-3 h-3" /> Última execução</div><p className="text-xs font-medium text-foreground">{formatDate(job.last_run_at)}</p><span className={`inline-flex mt-1 text-[9px] font-semibold px-1.5 py-0.5 rounded uppercase ${LAST_RUN_STYLES[job.last_run_status] || LAST_RUN_STYLES.never}`}>{LAST_RUN_LABELS[job.last_run_status] || job.last_run_status || "Nunca executado"}</span></div>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/20 p-3">
                    <div className="flex items-center justify-between gap-2 mb-2"><div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-foreground/45 font-semibold"><FolderOpen className="w-3.5 h-3.5 text-primary" /> Origens do backup</div><span className="text-[10px] text-foreground/40">{sources.length} item(ns)</span></div>
                    {sources.length ? <div className="flex flex-wrap gap-1.5">{sources.map(path => <span key={path} title={path} className="max-w-full truncate rounded-md border border-border bg-background px-2 py-1 text-[11px] font-mono text-foreground/65">{path}</span>)}</div> : <p className="text-xs text-foreground/40">Nenhuma origem configurada.</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-xs text-foreground/45 truncate">Destino: <span className="text-foreground/65 font-medium">{storageName(job.storage_connection_id)}</span></p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => { setEditItem(job); setShowAdd(true); }} title="Editar job"><Pencil className="w-3.5 h-3.5 mr-1" /> Editar</Button>
                      {running ? <Button variant="destructive" size="sm" onClick={() => handleCancel(job)} disabled={cancelling}>{cancelling ? <><Loader className="w-3.5 h-3.5 mr-1 animate-spin" /> Cancelando</> : <><Square className="w-3.5 h-3.5 mr-1 fill-current" /> Cancelar</>}</Button> : <Button size="sm" onClick={() => handleRunNow(job)} disabled={!online}><Zap className="w-3.5 h-3.5 mr-1" /> Executar agora</Button>}
                      <Button variant="outline" size="sm" onClick={() => setRestoreJob(job)} disabled={!online || running || restoreVersions.length === 0} title={restoreVersions.length ? "Restaurar uma versão deste job" : "Nenhuma cópia concluída para restaurar"}><RotateCcw className="w-3.5 h-3.5 mr-1" /> Restaurar</Button>
                      <Button variant="outline" size="sm" onClick={() => handleToggle(job)}>{job.status === "active" ? <><Pause className="w-3.5 h-3.5 mr-1" /> Pausar</> : <><Play className="w-3.5 h-3.5 mr-1" /> Ativar</>}</Button>
                      <Button variant="outline" size="sm" onClick={() => handleDelete(job)} disabled={deleting || running} className="text-destructive" title="Excluir job e cópias">{deleting ? <Loader className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}</Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <RestoreDialog open={!!restoreJob} onOpenChange={value => { if (!value) setRestoreJob(null); }} job={restoreJob} backups={restoreJob ? history.filter(item => item.backup_job_id === restoreJob.id && item.status === "success" && item.backup_file_path && item.run_type !== "restore") : []} onDataChange={onDataChange} />
      <AddBackupJobDialog key={editItem?.id || "new"} open={showAdd} onOpenChange={value => { setShowAdd(value); if (!value) setEditItem(null); }} clients={clients} connections={connections} assets={assets} onCreated={onDataChange} editItem={editItem} />
    </div>
  );
}

