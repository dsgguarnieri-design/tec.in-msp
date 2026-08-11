import React, { useMemo } from "react";
import { Globe } from "lucide-react";

function formatDuration(seconds) {
  if (!seconds) return "0s";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}min`;
  return `${(seconds / 3600).toFixed(1)}h`;
}

function cleanTitle(title) {
  if (!title) return "—";
  return title
    .replace(/\s*-\s*(Pessoal|InPrivate|Microsoft\s+Edge).*$/i, "")
    .replace(/\s*e mais \d+ p[áa]ginas?.*$/i, "")
    .replace(/\|/g, "·")
    .trim();
}

export default function WebsiteUsagePanel({ activities }) {
  const topSites = useMemo(() => {
    const map = {};
    activities.filter(a => a.category === "website").forEach(a => {
      const rawTitle = a.window_title || a.app_name || "—";
      const title = cleanTitle(rawTitle);
      const shortTitle = title.length > 48 ? title.substring(0, 48) + "…" : title;
      const host = a.hostname || "—";
      const user = a.username || "—";
      const userKey = `${host}\\${user}`;
      if (!map[shortTitle]) {
        map[shortTitle] = {
          title: shortTitle,
          fullTitle: rawTitle,
          duration: 0,
          visits: 0,
          browser: a.app_name,
          hosts: {},
          users: {},
        };
      }
      map[shortTitle].duration += a.duration_seconds || 0;
      map[shortTitle].visits++;
      map[shortTitle].hosts[host] = (map[shortTitle].hosts[host] || 0) + (a.duration_seconds || 0);
      map[shortTitle].users[userKey] = (map[shortTitle].users[userKey] || 0) + (a.duration_seconds || 0);
    });

    const result = Object.values(map).map(s => {
      const topHost = Object.entries(s.hosts).sort((a, b) => b[1] - a[1])[0];
      const topUser = Object.entries(s.users).sort((a, b) => b[1] - a[1])[0];
      return {
        ...s,
        topHost: topHost ? topHost[0] : "—",
        topUser: topUser ? topUser[0].split("\\").pop() : "—",
      };
    });

    return result.sort((a, b) => b.duration - a.duration).slice(0, 10);
  }, [activities]);

  const maxDuration = topSites[0]?.duration || 1;

  return (
    <div className="bg-card rounded-xl border border-border p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-4 shrink-0">
        <Globe className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider">Sites Mais Acessados</h3>
      </div>
      {topSites.length === 0 ? (
        <p className="text-sm text-foreground/40 text-center py-12">Nenhuma navegação registrada.</p>
      ) : (
        <div className="space-y-3 overflow-y-auto max-h-96 pr-1">
          {topSites.map((s, i) => (
            <div key={i} className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 bg-secondary text-foreground/50 mt-0.5">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5 gap-2">
                  <p className="text-sm font-medium text-foreground truncate" title={s.fullTitle}>{s.title}</p>
                  <p className="text-xs text-foreground/60 font-mono-tech shrink-0">{formatDuration(s.duration)}</p>
                </div>
                <div className="h-1.5 rounded-full bg-secondary/50 overflow-hidden mb-1">
                  <div className="h-full bg-blue-400 rounded-full" style={{ width: `${(s.duration / maxDuration) * 100}%` }} />
                </div>
                <div className="flex items-center gap-3 text-[10px] text-foreground/40">
                  <span className="truncate" title={`Host: ${s.topHost}`}>🖥 {s.topHost}</span>
                  <span className="truncate" title={`Usuário: ${s.topUser}`}>👤 {s.topUser}</span>
                  <span className="shrink-0">{s.visits} acessos</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}