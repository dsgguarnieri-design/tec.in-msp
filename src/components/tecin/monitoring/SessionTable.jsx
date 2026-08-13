import React, { useMemo } from "react";
import { formatDateTime } from "@/utils/formatDate";

function formatDuration(ms) {
  if (!ms) return "—";
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}min`;
  return `${Math.floor(min / 60)}h ${min % 60}min`;
}

export default function SessionTable({ sessions, clients }) {
  const clientMap = useMemo(() => {
    const map = {};
    if (Array.isArray(clients)) clients.forEach(c => { map[c.id] = c; });
    return map;
  }, [clients]);

  const consolidated = useMemo(() => {
    const map = {};
    sessions.forEach(s => {
      const key = `${s.hostname || "—"}\\${s.username || "—"}`;
      if (!map[key]) {
        map[key] = {
          hostname: s.hostname,
          username: s.username,
          client_id: s.client_id,
          sessionCount: 0,
          totalDuration: 0,
          hasActive: false,
          latestLogin: null,
          latestLogout: null,
        };
      }
      const entry = map[key];
      entry.sessionCount++;
      entry.totalDuration += s.duration_ms || 0;
      if (s.logout_time && s.duration_ms) {
        if (!entry.latestLogout || new Date(s.logout_time) > new Date(entry.latestLogout)) {
          entry.latestLogout = s.logout_time;
        }
      } else {
        entry.hasActive = true;
      }
      if (s.login_time) {
        if (!entry.latestLogin || new Date(s.login_time) > new Date(entry.latestLogin)) {
          entry.latestLogin = s.login_time;
        }
      }
    });

    return Object.values(map)
      .sort((a, b) => new Date(b.latestLogin || 0) - new Date(a.latestLogin || 0))
      .slice(0, 20);
  }, [sessions]);

  const completedDurations = consolidated.filter(s => !s.hasActive && s.totalDuration > 0);
  const avgMs = completedDurations.length > 0
    ? completedDurations.reduce((sum, s) => sum + s.totalDuration, 0) / completedDurations.length
    : 0;

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-border shrink-0 flex items-center justify-between">
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider">Sessões Recentes</h3>
        {avgMs > 0 && (
          <span className="text-xs text-foreground/50">
            Média: <span className="font-semibold text-foreground/70 font-mono-tech">{formatDuration(avgMs)}</span>
          </span>
        )}
      </div>
      {consolidated.length === 0 ? (
        <p className="text-sm text-foreground/40 text-center py-12">Nenhuma sessão registrada no período.</p>
      ) : (
        <div className="overflow-auto max-h-96">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-secondary/30 z-10">
              <tr className="border-b border-border">
                <th className="text-left text-xs font-semibold text-foreground/60 px-4 py-2">Host</th>
                <th className="text-left text-xs font-semibold text-foreground/60 px-4 py-2 hidden md:table-cell">Empresa</th>
                <th className="text-left text-xs font-semibold text-foreground/60 px-4 py-2">Usuário</th>
                <th className="text-left text-xs font-semibold text-foreground/60 px-4 py-2 hidden lg:table-cell">Último Login</th>
                <th className="text-center text-xs font-semibold text-foreground/60 px-4 py-2 hidden sm:table-cell">Sessões</th>
                <th className="text-left text-xs font-semibold text-foreground/60 px-4 py-2">Tempo Total</th>
              </tr>
            </thead>
            <tbody>
              {consolidated.map((s, i) => {
                const client = s.client_id ? clientMap[s.client_id] : null;
                return (
                  <tr key={i} className="border-b border-border last:border-0 hover:bg-secondary/20">
                    <td className="px-4 py-2 font-medium text-foreground truncate max-w-[120px]">{s.hostname || "—"}</td>
                    <td className="px-4 py-2 text-foreground/70 hidden md:table-cell truncate max-w-[120px]">{client?.name || "—"}</td>
                    <td className="px-4 py-2 text-foreground/70 truncate max-w-[100px]">{s.username || "—"}</td>
                    <td className="px-4 py-2 text-foreground/50 hidden lg:table-cell text-xs">{s.latestLogin ? formatDateTime(s.latestLogin) : "—"}</td>
                    <td className="px-4 py-2 text-center text-foreground/50 hidden sm:table-cell text-xs font-mono-tech">{s.sessionCount}</td>
                    <td className="px-4 py-2 text-foreground/70">
                      {s.hasActive
                        ? <span className="inline-flex items-center gap-1 text-green-600 text-xs font-medium"><span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />Ativa</span>
                        : formatDuration(s.totalDuration)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}