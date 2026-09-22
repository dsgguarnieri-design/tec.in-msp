import React from "react";
import { Cloud, HardDrive, Database, AlertTriangle } from "lucide-react";

export default function BackupSummaryCards({ connections, jobs, history }) {
  const activeConnections = connections.filter(c => c.status === "connected").length;
  const activeJobs = jobs.filter(j => j.status === "active").length;

  const failedToday = history.filter(h => {
    if (h.status !== "failed") return false;
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return h.started_at && new Date(h.started_at) > yesterday;
  }).length;

  // Total geral: soma o uso real de todos os buckets conectados
  const totalSizeGB = connections
    .filter(c => c.status === "connected")
    .reduce((sum, c) => sum + (c.storage_used_gb || 0), 0)
    .toFixed(1);

  const cards = [
    { label: "Storages Conectados", value: activeConnections, icon: Cloud, color: "text-blue-600", bg: "bg-blue-50" },
    { label: "Jobs Ativos", value: activeJobs, icon: HardDrive, color: "text-green-600", bg: "bg-green-50" },
    { label: "Total em Backup", value: `${totalSizeGB} GB`, icon: Database, color: "text-primary", bg: "bg-primary/10" },
    { label: "Falhas (24h)", value: failedToday, icon: AlertTriangle, color: failedToday > 0 ? "text-red-600" : "text-foreground/40", bg: failedToday > 0 ? "bg-red-50" : "bg-secondary" },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
      {cards.map((card, i) => {
        const Icon = card.icon;
        return (
          <div key={i} className="bg-card rounded-lg border border-border p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-foreground/60 font-medium">{card.label}</span>
              <div className={`w-8 h-8 rounded-lg ${card.bg} flex items-center justify-center`}>
                <Icon className={`w-4 h-4 ${card.color}`} />
              </div>
            </div>
            <div className="text-2xl font-bold text-foreground">{card.value}</div>
          </div>
        );
      })}
    </div>
  );
}