import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle, XCircle, Loader, AlertCircle, Clock, RotateCcw } from "lucide-react";
import RestoreDialog from "./RestoreDialog";

const STATUS_ICONS = {
  success: { icon: CheckCircle, color: "text-green-500" },
  failed: { icon: XCircle, color: "text-red-500" },
  running: { icon: Loader, color: "text-blue-500" },
  partial: { icon: AlertCircle, color: "text-yellow-500" },
};

export default function BackupHistoryPanel({ history, jobs, clients, onDataChange }) {
  const [restoreBackup, setRestoreBackup] = useState(null);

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
        <div className="bg-card rounded-lg border border-border overflow-hidden">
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
                      <td className="px-3 py-2 text-foreground max-w-[320px]">
                        <div>{getJobName(h.backup_job_id)}</div>
                        {h.error_message && (
                          <p className="mt-1 text-xs text-red-500 whitespace-normal break-words" title={h.error_message}>
                            {h.error_message}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-foreground/60 hidden md:table-cell">{getClientName(h.client_id)}</td>
                      <td className="px-3 py-2 text-foreground/60">{formatDate(h.started_at)}</td>
                      <td className="px-3 py-2 text-foreground/60 hidden sm:table-cell">{formatDuration(h.duration_ms)}</td>
                      <td className="px-3 py-2 text-foreground/60">{formatSize(h.size_mb)}</td>
                      <td className="px-3 py-2 text-foreground/60 hidden lg:table-cell capitalize">{h.run_type}</td>
                      <td className="px-3 py-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setRestoreBackup({ ...h, job_name: getJobName(h.backup_job_id) })}
                          disabled={!canRestore}
                          className="h-7"
                        >
                          <RotateCcw className="w-3 h-3 mr-1" />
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
      <RestoreDialog
        open={!!restoreBackup}
        onOpenChange={(v) => !v && setRestoreBackup(null)}
        backup={restoreBackup}
        onDataChange={onDataChange}
      />
    </div>
  );
}