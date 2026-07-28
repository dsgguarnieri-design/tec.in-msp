import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { Loader2, RefreshCw, XCircle, RotateCcw, Terminal, ListTree, Cog, DownloadCloud, Search, X } from "lucide-react";

const PATCH_TASK_TYPES = new Set([
  "windows_update_scan",
  "windows_update",
  "software_update_scan",
  "software_update_install",
]);

function UpdateResultCard({ title, task }) {
  if (!task) return null;
  const result = task.result || {};
  const completed = task.status === "completed";
  const updates = Array.isArray(result.updates) ? result.updates : [];

  return (
    <div className="rounded-lg border border-border p-3 bg-background">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-foreground">{title}</span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${completed ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
            {completed ? "Concluído" : "Falhou"}
          </span>
          {result.reboot_required && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">Reinicialização necessária</span>}
        </div>
        <span className="text-[10px] text-foreground/40">
          {task.executed_at ? new Date(task.executed_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : ""}
        </span>
      </div>
      <div className="flex flex-wrap gap-2 mb-2 text-[10px] text-foreground/60">
        {Number.isFinite(result.pending_count) && <span>Pendentes: <strong>{result.pending_count}</strong></span>}
        {Number.isFinite(result.installed_count) && <span>Instaladas: <strong>{result.installed_count}</strong></span>}
        {Number.isFinite(result.failed_count) && <span>Falhas: <strong>{result.failed_count}</strong></span>}
      </div>
      {result.message && <p className="text-xs text-foreground/70 mb-2">{result.message}</p>}
      {updates.length > 0 && (
        <div className="max-h-36 overflow-y-auto rounded-md border border-border mb-2 divide-y divide-border">
          {updates.map((update, index) => (
            <div key={`${update.id || update.title || "update"}-${index}`} className="px-2 py-1.5 text-[11px]">
              <p className="font-medium text-foreground break-words">{update.title || update.name || update.id}</p>
              {(update.version || update.available_version || update.status || update.kb_articles) && (
                <p className="text-foreground/50 break-words">
                  {[update.version && `Atual: ${update.version}`, update.available_version && `Nova: ${update.available_version}`, update.status, update.kb_articles].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      {result.output && <pre className="text-[11px] text-foreground/60 whitespace-pre-wrap max-h-40 overflow-auto font-mono-tech rounded-md bg-secondary/30 p-2">{result.output}</pre>}
    </div>
  );
}

export default function AssetTaskManager({ asset, isAdmin }) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [searchProc, setSearchProc] = useState("");
  const [searchSvc, setSearchSvc] = useState("");
  const [activeTab, setActiveTab] = useState("processes");
  const pollRef = useRef(null);

  useEffect(() => {
    loadTasks();
    const unsub = base44.entities.AssetTask.subscribe(() => loadTasks());
    return () => { unsub(); if (pollRef.current) clearInterval(pollRef.current); };
  }, [asset.id]);

  // Auto-poll while there are pending tasks
  useEffect(() => {
    const hasPending = tasks.some(t => t.status === "pending");
    if (hasPending && !pollRef.current) {
      pollRef.current = setInterval(() => loadTasks(), 5000);
    } else if (!hasPending && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  }, [tasks]);

  const loadTasks = async () => {
    try {
      const list = await base44.entities.AssetTask.filter(
        { asset_id: asset.id },
        "-created_date",
        30
      );
      const staleTasks = list.filter((task) =>
        task.status === "pending" &&
        task.created_date &&
        new Date(task.created_date).getTime() < Date.now() - (task.patch_policy_id ? 24 * 60 * 60 * 1000 : PATCH_TASK_TYPES.has(task.task_type) ? 2 * 60 * 60 * 1000 : 15 * 60 * 1000)
      );
      const visibleTasks = list.map((task) =>
        staleTasks.some((stale) => stale.id === task.id)
          ? {
              ...task,
              status: "failed",
              result: { success: false, message: "Tempo limite excedido - agente nao respondeu" },
            }
          : task
      );
      setTasks(visibleTasks);

      if (staleTasks.length > 0 && user?.role === "admin") {
        const executedAt = new Date().toISOString();
        await Promise.all(staleTasks.map((task) =>
          base44.entities.AssetTask.update(task.id, {
            status: "failed",
            result: { success: false, message: "Tempo limite excedido - agente nao respondeu" },
            executed_at: executedAt,
          }).catch(() => null)
        ));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const createTask = async (task_type, parameters = {}) => {
    setActionLoading(task_type);
    try {
      await base44.entities.AssetTask.create({
        asset_id: asset.id,
        hostname: asset.hostname,
        task_type,
        parameters,
        status: "pending",
        requested_by: user?.email || "",
      });
      toast({ title: "Tarefa enviada", description: "O agente executará em até 10 segundos." });
      loadTasks();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleKillProcess = async (processName, pid) => {
    if (!window.confirm(`Encerrar "${processName}" (PID: ${pid})?`)) return;
    setActionLoading(`kill_${pid}`);
    try {
      await base44.entities.AssetTask.create({
        asset_id: asset.id,
        hostname: asset.hostname,
        task_type: "kill_process",
        parameters: { process_name: processName, pid },
        status: "pending",
        requested_by: user?.email || "",
      });
      toast({ title: "Encerramento solicitado", description: `${processName} será encerrado pelo agente.` });
      loadTasks();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRestartService = async (serviceName) => {
    if (!window.confirm(`Reiniciar serviço "${serviceName}"?`)) return;
    setActionLoading(`svc_${serviceName}`);
    try {
      await base44.entities.AssetTask.create({
        asset_id: asset.id,
        hostname: asset.hostname,
        task_type: "restart_service",
        parameters: { service_name: serviceName },
        status: "pending",
        requested_by: user?.email || "",
      });
      toast({ title: "Reinício solicitado", description: `${serviceName} será reiniciado pelo agente.` });
      loadTasks();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleInstallWindowsUpdates = () => {
    if (!window.confirm("Instalar agora todas as atualizações pendentes do Windows? O agente não reiniciará a máquina automaticamente.")) return;
    createTask("windows_update", { allow_reboot: false });
  };

  const handleInstallSoftwareUpdates = () => {
    if (!window.confirm("Atualizar agora todos os softwares compatíveis com o WinGet? Aplicativos em uso podem ser fechados pelo instalador.")) return;
    createTask("software_update_install", { update_all: true, allow_reboot: false });
  };

  // Get latest results
  const latestProcessList = tasks.find(t => t.task_type === "list_processes" && t.status === "completed");
  const latestServiceList = tasks.find(t => t.task_type === "list_services" && t.status === "completed");
  const latestWuScanTask = tasks.find(t => t.task_type === "windows_update_scan" && (t.status === "completed" || t.status === "failed"));
  const latestWuInstallTask = tasks.find(t => t.task_type === "windows_update" && (t.status === "completed" || t.status === "failed"));
  const latestSoftwareScanTask = tasks.find(t => t.task_type === "software_update_scan" && (t.status === "completed" || t.status === "failed"));
  const latestSoftwareInstallTask = tasks.find(t => t.task_type === "software_update_install" && (t.status === "completed" || t.status === "failed"));

  const processes = (latestProcessList?.result?.processes || []).filter(p =>
    !searchProc || p.name?.toLowerCase().includes(searchProc.toLowerCase()) || String(p.pid).includes(searchProc)
  );
  const services = (latestServiceList?.result?.services || []).filter(s =>
    !searchSvc || s.name?.toLowerCase().includes(searchSvc.toLowerCase()) || s.display_name?.toLowerCase().includes(searchSvc.toLowerCase())
  );

  const pendingCount = tasks.filter(t => t.status === "pending").length;

  const tabs = [
    { id: "processes", label: "Processos", icon: ListTree },
    { id: "services", label: "Serviços", icon: Cog },
    { id: "updates", label: "Atualizações", icon: DownloadCloud },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider flex items-center gap-1.5">
          <Terminal className="w-3.5 h-3.5" />
          Gerenciador Remoto
        </h4>
        {pendingCount > 0 && (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium flex items-center gap-1">
            <Loader2 className="w-3 h-3 animate-spin" /> {pendingCount} pendente(s)
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-3 border-b border-border">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 transition-colors ${
              activeTab === tab.id
                ? "border-primary text-primary"
                : "border-transparent text-foreground/50 hover:text-foreground"
            }`}
          >
            <tab.icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Processes Tab */}
      {activeTab === "processes" && (
        <div>
          <div className="flex items-center gap-2 mb-2">
            <button
              onClick={() => createTask("list_processes")}
              disabled={actionLoading === "list_processes"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {actionLoading === "list_processes" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Listar Processos
            </button>
            {processes.length > 0 && (
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-foreground/40 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  value={searchProc}
                  onChange={e => setSearchProc(e.target.value)}
                  placeholder="Filtrar..."
                  className="w-full pl-7 pr-3 py-1.5 text-xs rounded-md border border-border bg-input"
                />
                {searchProc && (
                  <button onClick={() => setSearchProc("")} className="absolute right-2 top-1/2 -translate-y-1/2">
                    <X className="w-3 h-3 text-foreground/40" />
                  </button>
                )}
              </div>
            )}
          </div>
          {processes.length === 0 ? (
            <p className="text-sm text-foreground/40 text-center py-4">
              {latestProcessList?.status === "pending" ? "Aguardando resposta do agente..." : "Clique em \"Listar Processos\" para ver os processos em execução."}
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-secondary/50">
                  <tr>
                    <th className="text-left px-2 py-1.5 font-medium text-foreground/60">Processo</th>
                    <th className="text-right px-2 py-1.5 font-medium text-foreground/60">PID</th>
                    <th className="text-right px-2 py-1.5 font-medium text-foreground/60">CPU</th>
                    <th className="text-right px-2 py-1.5 font-medium text-foreground/60">RAM</th>
                    {isAdmin && <th className="px-2 py-1.5"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {processes.map((p, i) => (
                    <tr key={i} className="hover:bg-secondary/30">
                      <td className="px-2 py-1.5 font-medium text-foreground truncate max-w-[120px]">{p.name}</td>
                      <td className="px-2 py-1.5 text-right font-mono-tech text-foreground/60">{p.pid}</td>
                      <td className="px-2 py-1.5 text-right font-mono-tech text-foreground/60">{p.cpu?.toFixed(1) || "—"}</td>
                      <td className="px-2 py-1.5 text-right font-mono-tech text-foreground/60">{p.memory_mb ? `${p.memory_mb} MB` : "—"}</td>
                      {isAdmin && (
                        <td className="px-2 py-1.5 text-right">
                          <button
                            onClick={() => handleKillProcess(p.name, p.pid)}
                            disabled={actionLoading === `kill_${p.pid}`}
                            className="p-1 rounded-md hover:bg-destructive/10 text-foreground/40 hover:text-destructive transition-colors disabled:opacity-50"
                            title="Encerrar processo"
                          >
                            {actionLoading === `kill_${p.pid}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Services Tab */}
      {activeTab === "services" && (
        <div>
          <div className="flex items-center gap-2 mb-2">
            <button
              onClick={() => createTask("list_services")}
              disabled={actionLoading === "list_services"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {actionLoading === "list_services" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Listar Serviços
            </button>
            {services.length > 0 && (
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-foreground/40 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  value={searchSvc}
                  onChange={e => setSearchSvc(e.target.value)}
                  placeholder="Filtrar..."
                  className="w-full pl-7 pr-3 py-1.5 text-xs rounded-md border border-border bg-input"
                />
                {searchSvc && (
                  <button onClick={() => setSearchSvc("")} className="absolute right-2 top-1/2 -translate-y-1/2">
                    <X className="w-3 h-3 text-foreground/40" />
                  </button>
                )}
              </div>
            )}
          </div>
          {services.length === 0 ? (
            <p className="text-sm text-foreground/40 text-center py-4">
              {latestServiceList?.status === "pending" ? "Aguardando resposta do agente..." : "Clique em \"Listar Serviços\" para ver os serviços do Windows."}
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-secondary/50">
                  <tr>
                    <th className="text-left px-2 py-1.5 font-medium text-foreground/60">Serviço</th>
                    <th className="text-left px-2 py-1.5 font-medium text-foreground/60">Status</th>
                    <th className="text-left px-2 py-1.5 font-medium text-foreground/60">Início</th>
                    {isAdmin && <th className="px-2 py-1.5"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {services.map((s, i) => (
                    <tr key={i} className="hover:bg-secondary/30">
                      <td className="px-2 py-1.5 min-w-0">
                        <p className="font-medium text-foreground truncate max-w-[120px]">{s.display_name || s.name}</p>
                        {s.display_name && <p className="text-[10px] text-foreground/40 truncate">{s.name}</p>}
                      </td>
                      <td className="px-2 py-1.5">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                          s.status === "Running" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"
                        }`}>{s.status}</span>
                      </td>
                      <td className="px-2 py-1.5 text-foreground/60">{s.start_type || "—"}</td>
                      {isAdmin && (
                        <td className="px-2 py-1.5 text-right">
                          <button
                            onClick={() => handleRestartService(s.name)}
                            disabled={actionLoading === `svc_${s.name}`}
                            className="p-1 rounded-md hover:bg-primary/10 text-foreground/40 hover:text-primary transition-colors disabled:opacity-50"
                            title="Reiniciar serviço"
                          >
                            {actionLoading === `svc_${s.name}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Patch automation tab */}
      {activeTab === "updates" && (
        <div className="space-y-3">
          <section className="rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h5 className="text-sm font-semibold text-foreground">Windows Update</h5>
                <p className="text-[11px] text-foreground/50">Verifique primeiro e instale somente após confirmação. A reinicialização nunca é automática.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => createTask("windows_update_scan")} disabled={actionLoading === "windows_update_scan"} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-xs font-semibold hover:bg-secondary/50 transition-colors disabled:opacity-50">
                  {actionLoading === "windows_update_scan" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Verificar
                </button>
                {isAdmin && (
                  <button onClick={handleInstallWindowsUpdates} disabled={actionLoading === "windows_update"} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50">
                    {actionLoading === "windows_update" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DownloadCloud className="w-3.5 h-3.5" />} Instalar pendentes
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <UpdateResultCard title="Última verificação" task={latestWuScanTask} />
              <UpdateResultCard title="Última instalação" task={latestWuInstallTask} />
              {!latestWuScanTask && !latestWuInstallTask && <p className="text-xs text-foreground/40 text-center py-2">Nenhuma verificação executada.</p>}
            </div>
          </section>

          <section className="rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h5 className="text-sm font-semibold text-foreground">Softwares instalados (WinGet)</h5>
                <p className="text-[11px] text-foreground/50">Atualiza aplicativos reconhecidos pelo WinGet em modo silencioso, respeitando pacotes fixados.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => createTask("software_update_scan")} disabled={actionLoading === "software_update_scan"} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-xs font-semibold hover:bg-secondary/50 transition-colors disabled:opacity-50">
                  {actionLoading === "software_update_scan" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Verificar softwares
                </button>
                {isAdmin && (
                  <button onClick={handleInstallSoftwareUpdates} disabled={actionLoading === "software_update_install"} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50">
                    {actionLoading === "software_update_install" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DownloadCloud className="w-3.5 h-3.5" />} Atualizar compatíveis
                  </button>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <UpdateResultCard title="Última verificação" task={latestSoftwareScanTask} />
              <UpdateResultCard title="Última instalação" task={latestSoftwareInstallTask} />
              {!latestSoftwareScanTask && !latestSoftwareInstallTask && <p className="text-xs text-foreground/40 text-center py-2">Nenhuma verificação executada.</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
