import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { Cloud, Plus, Mail, Files, MessageSquare, HardDrive, GripVertical } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import AddSaaSSourceDialog from "./AddSaaSSourceDialog";
import SaasSourceCard from "./SaasSourceCard";

const PROVIDER_CONFIG = {
  onedrive: { label: "OneDrive", icon: HardDrive, color: "text-blue-600" },
  exchange_mail: { label: "E-mail (Exchange)", icon: Mail, color: "text-orange-600" },
  sharepoint: { label: "SharePoint", icon: Files, color: "text-teal-600" },
  teams: { label: "Teams", icon: MessageSquare, color: "text-indigo-600" },
  gdrive: { label: "Google Drive", icon: HardDrive, color: "text-green-600" },
  gmail: { label: "Gmail", icon: Mail, color: "text-red-600" },
};

function invokeErrorMessage(error, fallback) {
  const message = error?.response?.data?.error || error?.data?.error || error?.message || fallback;
  if (/\b429\b|rate limit|too many requests/i.test(String(message))) {
    return "Há outra solicitação em processamento ou o limite temporário foi atingido. Aguarde alguns segundos e tente novamente.";
  }
  return String(message || fallback);
}

export default function SaaSSourcePanel({ sources, clients, connections, onDataChange }) {
  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [backing, setBacking] = useState(null);
  const [verifying, setVerifying] = useState(null);
  const [scanning, setScanning] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [running, setRunning] = useState([]);
  const liveRefreshTimerRef = useRef(null);
  const [layoutMode, setLayoutMode] = useState(() => localStorage.getItem("sentix-saas-layout") || "manual");
  const [manualOrder, setManualOrder] = useState(() => {
    try { return JSON.parse(localStorage.getItem("sentix-saas-order") || "[]"); } catch { return []; }
  });
  const [draggedId, setDraggedId] = useState(null);
  const { toast } = useToast();

  useEffect(() => {
    const ids = sources.map(s => s.id);
    setManualOrder(current => {
      const next = [...current.filter(id => ids.includes(id)), ...ids.filter(id => !current.includes(id))];
      if (next.join("|") !== current.join("|")) localStorage.setItem("sentix-saas-order", JSON.stringify(next));
      return next;
    });
  }, [sources]);

  const displaySources = useMemo(() => {
    const list = [...sources];
    const clientName = (clientId) => clients.find(c => c.id === clientId)?.name || "—";
    if (layoutMode === "client") {
      return list.sort((a, b) => clientName(a.client_id).localeCompare(clientName(b.client_id), "pt-BR") ||
        (PROVIDER_CONFIG[a.provider]?.label || a.provider).localeCompare(PROVIDER_CONFIG[b.provider]?.label || b.provider, "pt-BR"));
    }
    if (layoutMode === "provider") {
      return list.sort((a, b) => (PROVIDER_CONFIG[a.provider]?.label || a.provider).localeCompare(PROVIDER_CONFIG[b.provider]?.label || b.provider, "pt-BR") ||
        clientName(a.client_id).localeCompare(clientName(b.client_id), "pt-BR"));
    }
    const positions = new Map(manualOrder.map((id, index) => [id, index]));
    return list.sort((a, b) => (positions.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (positions.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  }, [sources, clients, layoutMode, manualOrder]);

  const changeLayout = (value) => {
    setLayoutMode(value);
    localStorage.setItem("sentix-saas-layout", value);
  };

  const dropBefore = (targetId) => {
    if (layoutMode !== "manual" || !draggedId || draggedId === targetId) return;
    setManualOrder(current => {
      const next = current.filter(id => id !== draggedId);
      const targetIndex = next.indexOf(targetId);
      next.splice(targetIndex < 0 ? next.length : targetIndex, 0, draggedId);
      localStorage.setItem("sentix-saas-order", JSON.stringify(next));
      return next;
    });
    setDraggedId(null);
  };

  const loadTasks = useCallback(async () => {
    try {
      setTasks(await base44.entities.SaaSBackupTask.list('-created_date', 200));
    } catch {
      // Preserve the last confirmed data on transient failures.
    }
  }, []);

  // Transferencias grandes em andamento (progresso ao vivo no cartao)
  const loadTransfers = useCallback(async () => {
    try {
      setTransfers(await base44.entities.SaaSLargeTransfer.filter({ status: "pending" }, "-updated_date", 100));
    } catch {
      // Preserve progress instead of erasing it on rate limiting.
    }
  }, []);

  // Execucoes de backup em curso (progresso geral do cartao)
  const loadRunning = useCallback(async () => {
    try {
      const list = await base44.entities.BackupHistory.filter({ status: "running" }, "-started_at", 50);
      // Execucoes "running" ha mais de 15 min sao residuais (run morto): ignora
      const fresh = Date.now() - 15 * 60 * 1000;
      setRunning(list.filter(h => h.started_at && new Date(h.backup_progress?.updated_at || h.started_at).getTime() > fresh));
    } catch {
      // Preserve running tasks on transient failures.
    }
  }, []);

  const scheduleLiveRefresh = useCallback(() => {
    if (liveRefreshTimerRef.current) return;
    liveRefreshTimerRef.current = setTimeout(() => {
      liveRefreshTimerRef.current = null;
      loadTransfers();
      loadRunning();
    }, 15000);
  }, [loadTransfers, loadRunning]);

  useEffect(() => {
    loadTasks();
    loadTransfers();
    loadRunning();
    // Progresso ao vivo: cada item copiado / parte enviada atualiza os registros
    const unsubT = base44.entities.SaaSLargeTransfer.subscribe(scheduleLiveRefresh);
    const unsubH = base44.entities.BackupHistory.subscribe(scheduleLiveRefresh);
    return () => {
      unsubT(); unsubH();
      if (liveRefreshTimerRef.current) clearTimeout(liveRefreshTimerRef.current);
    };
  }, [loadTasks, loadTransfers, loadRunning, scheduleLiveRefresh]);

  const getClientName = (clientId) => clients.find(c => c.id === clientId)?.name || "—";
  const getStorageName = (storageId) => connections.find(c => c.id === storageId)?.display_name || "—";

  const handleBackup = async (source) => {
    if (source.last_backup_status === "running" || running.some(h => h.backup_job_id === source.id) || transfers.some(t => t.source_id === source.id)) {
      toast({ title: "Backup já em andamento", description: "Aguarde a execução atual terminar; uma segunda cópia não será iniciada." });
      return;
    }
    setBacking(source.id);
    try {
      // Respeita o modo programado na rotina da fonte (incremental etc.);
      // sem rotina ativa, executa o modo completo
      const routine = tasks.find(t => t.source_id === source.id && t.enabled !== false);
      const resp = await base44.functions.invoke("dispatchSaaSBackup", {
        source_id: source.id,
        backup_mode: routine?.backup_mode || "full"
      });
      if (resp.data?.success) {
        const r = resp.data.results?.find(x => x.source_id === source.id);
        if (!r || r.success !== true) throw new Error(r?.error || "Backup não confirmou sucesso para esta fonte");
        if (r?.cancelled) {
          toast({ title: "Backup cancelado", description: "A execução foi interrompida sem publicar uma cópia incompleta." });
        } else if (r?.timed_out) {
          toast({ title: "Backup em andamento", description: "Arquivos grandes continuam sendo transferidos automaticamente — acompanhe o progresso no cartão da fonte." });
        } else if (r?.has_issues) {
          toast({ title: "Backup concluído com pendências", description: r.issue_summary, variant: "destructive" });
        } else {
          toast({ title: "Backup concluído", description: `${r?.items_count ?? 0} itens copiados` });
        }
        onDataChange();
        loadTasks();
        loadTransfers();
        loadRunning();
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha no backup", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Backup não iniciado", description: invokeErrorMessage(e, "Falha no backup"), variant: "destructive" });
    } finally {
      setBacking(null);
    }
  };

  const handleScanRansomware = async (source) => {
    setScanning(source.id);
    try {
      const resp = await base44.functions.invoke("detectRansomware", { source_id: source.id });
      if (resp.data?.success) {
        const result = resp.data.results?.find(r => r.source_id === source.id);
        if (!result) {
          toast({ title: "Scan não executado", description: "Só é possível escanear fontes com pelo menos um backup concluído com sucesso. Execute um backup primeiro.", variant: "destructive" });
        } else if (result.suspicious) {
          toast({ title: "⚠️ Ransomware suspeito!", description: result.threats?.join("; "), variant: "destructive" });
        } else if (result.error) {
          toast({ title: "Scan falhou", description: result.error, variant: "destructive" });
        } else if ((result.files_analyzed ?? 0) === 0) {
          toast({ title: "Scan não concluído", description: "Nenhum arquivo foi analisado; o backup não foi marcado como limpo.", variant: "destructive" });
        } else {
          toast({ title: "Scan concluído", description: `Nenhuma anomalia detectada — entropia máx. ${result.max_entropy?.toFixed(2) ?? "—"} bits/byte em ${result.files_analyzed ?? 0} arquivo(s)` });
        }
        onDataChange();
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha no scan", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Erro", description: invokeErrorMessage(e, "Falha no scan"), variant: "destructive" });
    } finally {
      setScanning(null);
    }
  };

  const handleVerify = async (source) => {
    setVerifying(source.id);
    try {
      const resp = await base44.functions.invoke("verifySaaSBackup", { source_id: source.id });
      if (resp.data?.success) {
        const r = resp.data.results?.find(x => x.source_id === source.id);
        if (!r) {
          toast({ title: "Verificação não executada", description: "Só é possível verificar fontes com pelo menos um backup concluído com sucesso. Execute um backup primeiro.", variant: "destructive" });
        } else if (r.verified) {
          toast({ title: "Amostra verificada", description: `Arquivo: ${r.file_checked || "—"}. Não comprova a recuperação integral do backup.` });
        } else {
          toast({ title: "Verificação falhou", description: r.error || "Backup possivelmente corrompido", variant: "destructive" });
        }
        onDataChange();
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha na verificação", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Erro", description: invokeErrorMessage(e, "Falha na verificação"), variant: "destructive" });
    } finally {
      setVerifying(null);
    }
  };

  const handleCancel = async (source) => {
    if (!confirm(`Cancelar o backup em andamento de "${source.display_name || source.provider}"?\nOs dados de cópias já concluídas serão mantidos.`)) return;
    setCancelling(source.id);
    try {
      const resp = await base44.functions.invoke("cancelSaaSBackup", { source_id: source.id });
      if (!resp.data?.success) throw new Error(resp.data?.error || "Falha ao cancelar");
      toast({ title: "Cancelamento solicitado", description: "A execução está finalizando com segurança. As cópias concluídas permanecem no storage; aguarde o status “cancelado” antes de excluir." });
      await Promise.all([onDataChange(), loadTransfers(), loadRunning()]);
    } catch (e) {
      toast({ title: "Cancelamento falhou", description: invokeErrorMessage(e, "Falha ao cancelar o backup"), variant: "destructive" });
    } finally {
      setCancelling(null);
    }
  };

  const handleDelete = async (source) => {
    const cancelRequestedAt = new Date(source.cancel_requested_at || 0).getTime();
    const cancelConfirmedAt = new Date(source.cancel_confirmed_at || 0).getTime();
    const cancellationPending = cancelRequestedAt > 0 && cancelConfirmedAt < cancelRequestedAt &&
      Date.now() - cancelRequestedAt < 6 * 60 * 1000;
    if (cancellationPending) {
      toast({ title: "Cancelamento em andamento", description: "Aguarde a confirmação de que o processo parou antes de excluir os backups do storage.", variant: "destructive" });
      return;
    }
    if (source.last_backup_status === "running" || running.some(h => h.backup_job_id === source.id)) {
      toast({ title: "Cancele primeiro", description: "Interrompa o backup em andamento antes de excluir a fonte e seus dados.", variant: "destructive" });
      return;
    }
    if (!confirm(`EXCLUSÃO DEFINITIVA\n\nRemover a fonte "${source.display_name || source.provider}", todas as rotinas, históricos e TODOS os backups do Wasabi${source.dr_replication_enabled ? " e da réplica DR" : ""}?\n\nEssa ação não pode ser desfeita.`)) return;
    setDeleting(source.id);
    toast({
      title: source.deletion_status === "deleting" ? "Continuando exclusão" : "Exclusão iniciada",
      description: "Removendo os backups do Wasabi em lotes. Mantenha esta tela aberta; o cartão só será removido após a confirmação do storage."
    });
    try {
      let finalResult = null;
      for (let round = 0; round < 250; round++) {
        const resp = await base44.functions.invoke("deleteSaaSSource", {
          source_id: source.id,
          delete_storage_data: true
        });
        const result = resp.data || {};
        if (!result.success) throw new Error(result.error || "Falha ao remover");
        if (!result.in_progress) {
          finalResult = result;
          break;
        }
        // Atualiza periodicamente o contador no cartão sem bombardear a API.
        if (round % 4 === 0) await onDataChange();
        await new Promise(resolve => setTimeout(resolve, 750));
      }
      if (!finalResult?.source_deleted) {
        throw new Error("A exclusão continua pendente. Clique novamente na lixeira para retomar.");
      }
      const total = Number(finalResult.deleted_total || 0);
      toast({ title: "Fonte e backups removidos", description: `${total} objeto(s)/versão(ões) excluído(s) do storage. O cartão foi removido somente após a confirmação do Wasabi.` });
      await onDataChange();
    } catch (e) {
      await onDataChange();
      toast({ title: "Exclusão não concluída", description: invokeErrorMessage(e, "Falha ao remover"), variant: "destructive" });
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Backup SaaS (Cloud-to-Cloud)</h2>
          <p className="text-sm text-foreground/50">Backup nativo de OneDrive, Exchange, SharePoint e Teams do tenant Microsoft 365</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={layoutMode} onValueChange={changeLayout}>
            <SelectTrigger className="h-8 w-[190px] text-xs" aria-label="Organizar fontes">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="manual">Ordem manual (arrastar)</SelectItem>
              <SelectItem value="client">Agrupar por empresa</SelectItem>
              <SelectItem value="provider">Agrupar por tipo de fonte</SelectItem>
            </SelectContent>
          </Select>
          <Button size="sm" onClick={() => { setEditItem(null); setShowAdd(true); }}>
            <Plus className="w-4 h-4 mr-1.5" /> Adicionar Fonte
          </Button>
        </div>
      </div>

      {sources.length === 0 ? (
        <Card className="p-10 text-center">
          <Cloud className="w-10 h-10 mx-auto text-foreground/20 mb-3" />
          <p className="text-foreground/50 mb-3">Nenhuma fonte SaaS conectada</p>
          <Button size="sm" variant="outline" onClick={() => { setEditItem(null); setShowAdd(true); }}>
            <Plus className="w-4 h-4 mr-1.5" /> Conectar Microsoft 365 / Google Workspace
          </Button>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 items-start">
          {displaySources.map(source => {
            const cfg = PROVIDER_CONFIG[source.provider] || { label: source.provider, icon: Cloud, color: "" };
            return (
              <div
                key={source.id}
                draggable={layoutMode === "manual"}
                onDragStart={() => setDraggedId(source.id)}
                onDragEnd={() => setDraggedId(null)}
                onDragOver={event => { if (layoutMode === "manual") event.preventDefault(); }}
                onDrop={() => dropBefore(source.id)}
                className={`relative ${draggedId === source.id ? "opacity-50" : ""}`}
              >
                {layoutMode === "manual" && (
                  <div className="absolute right-2 top-1 z-10 flex items-center gap-1 text-[10px] text-foreground/35 pointer-events-none">
                    <GripVertical className="w-3 h-3" /> arraste
                  </div>
                )}
                <SaasSourceCard
                source={source}
                cfg={cfg}
                clientName={getClientName(source.client_id)}
                storageName={getStorageName(source.destination_storage_id)}
                tasks={tasks.filter(t => t.source_id === source.id)}
                transfers={transfers.filter(t => t.source_id === source.id)}
                runProgress={running.find(h => h.backup_job_id === source.id)}
                onTaskChanged={loadTasks}
                onBackup={() => handleBackup(source)}
                onCancel={() => handleCancel(source)}
                onVerify={() => handleVerify(source)}
                onScan={() => handleScanRansomware(source)}
                onEdit={() => { setEditItem(source); setShowAdd(true); }}
                onDelete={() => handleDelete(source)}
                busy={{
                  backing: backing === source.id,
                  verifying: verifying === source.id,
                  scanning: scanning === source.id,
                  cancelling: cancelling === source.id,
                  deleting: deleting === source.id,
                }}
              />
              </div>
            );
          })}
        </div>
      )}

      {showAdd && (
        <AddSaaSSourceDialog
          key={editItem?.id || "new"}
          clients={clients}
          connections={connections}
          onClose={() => { setShowAdd(false); setEditItem(null); }}
          onSaved={() => { setShowAdd(false); setEditItem(null); onDataChange(); }}
          editItem={editItem}
        />
      )}
    </div>
  );
}

