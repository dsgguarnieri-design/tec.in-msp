import React from "react";
import { Clock, Activity, Camera, Wifi, Timer, UserCheck, Bot, ListChecks, CircleAlert } from "lucide-react";

export default function MonitoringSummaryCards({ activeSessions, activitiesToday, screenshots, onlineAssets, totalTime, uniqueUsers, outdatedAgents, pendingTasks, failedTasks }) {
  const cards = [
    { label: "Sessões Ativas", value: activeSessions, icon: Clock, color: "bg-green-100 text-green-700" },
    { label: "Atividades Hoje", value: activitiesToday, icon: Activity, color: "bg-blue-100 text-blue-700" },
    { label: "Tempo Total", value: totalTime, icon: Timer, color: "bg-indigo-100 text-indigo-700" },
    { label: "Usuários Únicos", value: uniqueUsers, icon: UserCheck, color: "bg-cyan-100 text-cyan-700" },
    { label: "Capturas de Tela", value: screenshots, icon: Camera, color: "bg-purple-100 text-purple-700" },
    { label: "Ativos Online", value: onlineAssets, icon: Wifi, color: "bg-primary/10 text-primary" },
    { label: "Agentes desatualizados", value: outdatedAgents, icon: Bot, color: outdatedAgents > 0 ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700" },
    { label: "Tarefas pendentes", value: pendingTasks, icon: ListChecks, color: pendingTasks > 0 ? "bg-amber-100 text-amber-700" : "bg-secondary text-foreground/60" },
    { label: "Falhas remotas", value: failedTasks, icon: CircleAlert, color: failedTasks > 0 ? "bg-red-100 text-red-700" : "bg-secondary text-foreground/60" },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
      {cards.map((c, i) => (
        <div key={i} className="bg-card rounded-xl border border-border p-4 flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${c.color}`}>
            <c.icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-foreground/50 truncate">{c.label}</p>
            <p className="text-xl font-heading font-bold text-foreground">{c.value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
