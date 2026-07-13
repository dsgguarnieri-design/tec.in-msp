import React, { useMemo } from "react";
import { Users } from "lucide-react";

function formatDuration(seconds) {
  if (!seconds) return "0s";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}min`;
  return `${(seconds / 3600).toFixed(1)}h`;
}

export default function TopUsersPanel({ activities }) {
  const topUsers = useMemo(() => {
    const map = {};
    activities.forEach(a => {
      const key = a.username || "Desconhecido";
      if (!map[key]) map[key] = { username: key, totalSeconds: 0, apps: {} };
      map[key].totalSeconds += a.duration_seconds || 0;
      map[key].apps[a.app_name] = (map[key].apps[a.app_name] || 0) + (a.duration_seconds || 0);
    });
    return Object.values(map)
      .map(u => {
        const sortedApps = Object.entries(u.apps).sort((a, b) => b[1] - a[1]);
        return {
          username: u.username,
          totalSeconds: u.totalSeconds,
          uniqueApps: Object.keys(u.apps).length,
          topApp: sortedApps[0]?.[0] || "—",
        };
      })
      .sort((a, b) => b.totalSeconds - a.totalSeconds)
      .slice(0, 8);
  }, [activities]);

  const maxSeconds = topUsers[0]?.totalSeconds || 1;

  return (
    <div className="bg-white rounded-xl border border-border p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-4 shrink-0">
        <Users className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider">Usuários Mais Ativos</h3>
      </div>
      {topUsers.length === 0 ? (
        <p className="text-sm text-foreground/40 text-center py-12">Sem dados de atividade.</p>
      ) : (
        <div className="space-y-2 overflow-y-auto max-h-96">
          {topUsers.map((u, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                i === 0 ? "bg-amber-100 text-amber-700" : i === 1 ? "bg-slate-100 text-slate-600" : i === 2 ? "bg-orange-100 text-orange-700" : "bg-secondary text-foreground/50"
              }`}>{i + 1}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                  <p className="text-sm font-medium text-foreground truncate">{u.username}</p>
                  <p className="text-xs text-foreground/60 font-mono-tech shrink-0 ml-2">{formatDuration(u.totalSeconds)}</p>
                </div>
                <div className="h-1.5 rounded-full bg-secondary/50 overflow-hidden">
                  <div className="h-full bg-primary/60 rounded-full" style={{ width: `${(u.totalSeconds / maxSeconds) * 100}%` }} />
                </div>
                <p className="text-[10px] text-foreground/40 mt-0.5">{u.uniqueApps} apps · Principal: {u.topApp}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}