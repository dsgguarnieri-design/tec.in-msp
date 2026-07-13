import React from "react";
import { Card } from "@/components/ui/card";
import { Shield, AlertTriangle, CheckCircle, XCircle, Play, FileSearch, Activity, Download } from "lucide-react";

const ACTION_CONFIG = {
  saas_backup_started: { icon: Play, color: "text-blue-500", bg: "bg-blue-50" },
  saas_backup_success: { icon: CheckCircle, color: "text-green-500", bg: "bg-green-50" },
  saas_backup_failed: { icon: XCircle, color: "text-red-500", bg: "bg-red-50" },
  saas_backup_verified: { icon: FileSearch, color: "text-teal-500", bg: "bg-teal-50" },
  saas_verify_failed: { icon: AlertTriangle, color: "text-orange-500", bg: "bg-orange-50" },
};

export default function AuditLogPanel({ logs, clients }) {
  const getClientName = (clientId) => clients.find(c => c.id === clientId)?.name || "—";

  const handleExport = () => {
    const headers = ["Data", "Ação", "Descrição", "Cliente", "Usuário", "Papel"];
    const rows = logs.map(l => [
      new Date(l.created_date).toLocaleString("pt-BR"),
      l.action || "",
      (l.description || "").replace(/;/g, ","),
      getClientName(l.client_id),
      l.user_email || "",
      l.user_role || "",
    ]);
    const csv = [headers, ...rows].map(r => r.map(c => `"${c}"`).join(";")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auditoria-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold text-foreground">Trilha de Auditoria</h2>
        </div>
        {logs.length > 0 && (
          <button onClick={handleExport} className="text-xs text-primary hover:underline flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </button>
        )}
      </div>

      {logs.length === 0 ? (
        <div className="text-center py-12 text-foreground/40">
          <Activity className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>Nenhum evento registrado ainda</p>
          <p className="text-sm">Eventos de backup e verificação SaaS aparecerão aqui.</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
          {logs.map(log => {
            const cfg = ACTION_CONFIG[log.action] || { icon: Activity, color: "text-gray-500", bg: "bg-gray-50" };
            const Icon = cfg.icon;
            return (
              <div key={log.id} className="flex items-start gap-3 p-3 rounded-lg border border-border hover:bg-accent/30 transition-colors">
                <div className={`w-8 h-8 rounded-lg ${cfg.bg} flex items-center justify-center shrink-0`}>
                  <Icon className={`w-4 h-4 ${cfg.color}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-foreground truncate">{log.description}</span>
                    <span className="text-xs text-foreground/40 shrink-0 whitespace-nowrap">
                      {new Date(log.created_date).toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                    <span className="text-xs text-foreground/50">{getClientName(log.client_id)}</span>
                    <span className="text-xs text-foreground/40">{log.user_email}</span>
                    <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono">{log.action}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}