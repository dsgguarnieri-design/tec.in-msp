import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { CheckCircle, XCircle, Loader, AlertCircle, Clock, RotateCcw } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

const STATUS_ICONS = {
  success: { icon: CheckCircle, color: "text-green-500" },
  failed: { icon: XCircle, color: "text-red-500" },
  running: { icon: Loader, color: "text-blue-500" },
  partial: { icon: AlertCircle, color: "text-yellow-500" },
};

export default function BackupHistoryPanel({ history, jobs, clients, onDataChange }) {
  const { toast } = useToast();
  const [restoringIds, setRestoringIds] = useState([]);

  const handleRestore = async (h) => {
    if (restoringIds.includes(h.id)) return;
    if (h.status !== "success") {
      toast({ title: "Restore indisponível", description: "Apenas backups bem-sucedidos podem ser restaurados.", variant: "destructive" });
      return;
    }
    setRestoringIds(prev => [...prev, h.id]);
    try {
      const res = await base44.functions.invoke("dispatchRestore", { history_id: h.id });
      const result = res.data;
      if (result.success) {
        toast({ title: "Restore iniciado", description: "A tarefa foi enviada para o agente remoto. Os arquivos serão restaurados em C:\\RestoredBackup." });
        if (onDataChange) onDataChange();
      } else {
        toast({ title: "Erro", description: result.error || "Falha ao iniciar restore", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setRestoringIds(prev => prev.filter(id => id !== h.id));
    }
  };

  const getJobName = (jobId) => jobs.find(j => j.id === jobId)?.job_name || "—";
  const getClientName = (clientId) => clients.find(c => c.id === clientId)?.name || "—";

  const formatSize = (mb) => {
    if (!mb || mb === 0) return "—";
    if (mb < 1024) return `${mb.toFixed(0)} MB`;
    return `${(mb / 1024).toFixed(1)} GB`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  };

  const formatDuration = (ms) => {
    if (!ms || ms === 0) return "—";
    const min = Math.floor(ms / 60000);
    const sec = Math.floor((ms % 60000) / 1000);
    return `${min}m ${sec}s`;
  };

  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground mb-4">Histórico de Backups</h2>
      {history.length === 0 ? (
        <div className="text-center py-12 text-foreground/40">
          <Clock className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Nenhum backup executado ainda.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary/50 text-foreground/60 text-xs">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Status</th>
                  <th className="text-left px-3 py-2 font-medium">Job</th>
                  <th className="text-left px-3 py-2 font-medium hidden md:table-cell">Cliente</th>
                  <th className="text-left px-3 py-2 font-medium">Início</th>
                  <th className="text-left px-3 py-2 font-medium hidden sm:table-cell">Duração</th>
                  <th className="text-left px-3 py-2 font-medium">Tamanho</th>
                  <th className="text-left px-3 py-2 font-medium hidden lg:table-cell">Tipo</th>
                  <th className="text-left px-3 py-2 font-medium">Ações</th>
                </tr>
              </thead>
              <tbody>
                {history.map(h => {
                  const statusInfo = STATUS_ICONS[h.status] || STATUS_ICONS.failed;
                  const StatusIcon = statusInfo.icon;
                  const canRestore = h.status === "success" && h.backup_file_path;
                  return (
                    <tr key={h.id} className="border-t border-border hover:bg-secondary/30">
                      <td className="px-3 py-2">
                        <StatusIcon className={`w-4 h-4 ${statusInfo.color} ${h.status === "running" ? "animate-spin" : ""}`} />
                      </td>
                      <td className="px-3 py-2 text-foreground">{getJobName(h.backup_job_id)}</td>
                      <td className="px-3 py-2 text-foreground/60 hidden md:table-cell">{getClientName(h.client_id)}</td>
                      <td className="px-3 py-2 text-foreground/60">{formatDate(h.started_at)}</td>
                      <td className="px-3 py-2 text-foreground/60 hidden sm:table-cell">{formatDuration(h.duration_ms)}</td>
                      <td className="px-3 py-2 text-foreground/60">{formatSize(h.size_mb)}</td>
                      <td className="px-3 py-2 text-foreground/60 hidden lg:table-cell capitalize">{h.run_type}</td>
                      <td className="px-3 py-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRestore(h)}
                          disabled={!canRestore || restoringIds.includes(h.id)}
                          className="h-7"
                        >
                          {restoringIds.includes(h.id) ? (
                            <Loader className="w-3 h-3 mr-1 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3 h-3 mr-1" />
                          )}
                          Restaurar
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}