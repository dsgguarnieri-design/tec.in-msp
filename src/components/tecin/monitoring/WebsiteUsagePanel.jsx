import React, { useMemo } from "react";
import { Globe } from "lucide-react";

function formatDuration(seconds) {
  if (!seconds) return "0s";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}min`;
  return `${(seconds / 3600).toFixed(1)}h`;
}

export default function WebsiteUsagePanel({ activities }) {
  const topSites = useMemo(() => {
    const map = {};
    activities.filter(a => a.category === "website").forEach(a => {
      const title = a.window_title || a.app_name || "—";
      const shortTitle = title.length > 50 ? title.substring(0, 50) + "…" : title;
      if (!map[shortTitle]) map[shortTitle] = { title: shortTitle, duration: 0, visits: 0, browser: a.app_name };
      map[shortTitle].duration += a.duration_seconds || 0;
      map[shortTitle].visits++;
    });
    return Object.values(map).sort((a, b) => b.duration - a.duration).slice(0, 10);
  }, [activities]);

  const maxDuration = topSites[0]?.duration || 1;

  return (
    <div className="bg-white rounded-xl border border-border p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-4 shrink-0">
        <Globe className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider">Sites Mais Acessados</h3>
      </div>
      {topSites.length === 0 ? (
        <p className="text-sm text-foreground/40 text-center py-12">Nenhuma navegação registrada.</p>
      ) : (
        <div className="space-y-2 overflow-y-auto max-h-96">
          {topSites.map((s, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 bg-secondary text-foreground/50">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                  <p className="text-sm font-medium text-foreground truncate" title={s.title}>{s.title}</p>
                  <p className="text-xs text-foreground/60 font-mono-tech shrink-0 ml-2">{formatDuration(s.duration)}</p>
                </div>
                <div className="h-1.5 rounded-full bg-secondary/50 overflow-hidden">
                  <div className="h-full bg-blue-400 rounded-full" style={{ width: `${(s.duration / maxDuration) * 100}%` }} />
                </div>
                <p className="text-[10px] text-foreground/40 mt-0.5">{s.visits} acessos · {s.browser}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}