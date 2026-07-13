import React from "react";
import { formatDateTime } from "@/utils/formatDate";

function formatDuration(ms) {
  if (!ms) return "—";
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}min`;
  return `${Math.floor(min / 60)}h ${min % 60}min`;
}

export default function SessionTable({ sessions }) {
  return (
    <div className="bg-white rounded-xl border border-border overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-border shrink-0">
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider">Sessões Recentes</h3>
      </div>
      {sessions.length === 0 ? (
        <p className="text-sm text-foreground/40 text-center py-12">Nenhuma sessão registrada.</p>
      ) : (
        <div className="overflow-auto max-h-96">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-secondary/30 z-10">
              <tr className="border-b border-border">
                <th className="text-left text-xs font-semibold text-foreground/60 px-4 py-2">Host</th>
                <th className="text-left text-xs font-semibold text-foreground/60 px-4 py-2">Usuário</th>
                <th className="text-left text-xs font-semibold text-foreground/60 px-4 py-2 hidden md:table-cell">Login</th>
                <th className="text-left text-xs font-semibold text-foreground/60 px-4 py-2">Duração</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map(s => (
                <tr key={s.id} className="border-b border-border last:border-0 hover:bg-secondary/20">
                  <td className="px-4 py-2 font-medium text-foreground truncate max-w-[120px]">{s.hostname || "—"}</td>
                  <td className="px-4 py-2 text-foreground/70 truncate max-w-[100px]">{s.username || "—"}</td>
                  <td className="px-4 py-2 text-foreground/50 hidden md:table-cell text-xs">{s.login_time ? formatDateTime(s.login_time) : "—"}</td>
                  <td className="px-4 py-2 text-foreground/70">
                    {s.logout_time ? formatDuration(s.duration_ms) : <span className="inline-flex items-center gap-1 text-green-600 text-xs font-medium"><span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />Ativa</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}