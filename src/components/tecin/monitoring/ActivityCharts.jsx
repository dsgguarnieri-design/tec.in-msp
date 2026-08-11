import React, { useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

const COLORS = ["#E64729", "#1E3A50", "#3B82F6", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899", "#06B6D4", "#84CC16", "#F97316"];

function formatDuration(seconds) {
  if (!seconds) return "0s";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}min`;
  return `${(seconds / 3600).toFixed(1)}h`;
}

export default function ActivityCharts({ activities }) {
  const topApps = useMemo(() => {
    const map = {};
    activities.filter(a => a.category === "application").forEach(a => {
      const key = a.app_name || "—";
      if (!map[key]) map[key] = { name: a.app_name, duration: 0 };
      map[key].duration += a.duration_seconds || 0;
    });
    return Object.values(map).sort((a, b) => b.duration - a.duration).slice(0, 8);
  }, [activities]);

  const topSites = useMemo(() => {
    const map = {};
    activities.filter(a => a.category === "website").forEach(a => {
      const key = a.window_title || a.app_name || "—";
      if (!map[key]) map[key] = { name: key, shortName: key.length > 25 ? key.substring(0, 25) + "…" : key, duration: 0 };
      map[key].duration += a.duration_seconds || 0;
    });
    return Object.values(map).sort((a, b) => b.duration - a.duration).slice(0, 8);
  }, [activities]);

  const categoryData = useMemo(() => {
    const map = { application: 0, website: 0 };
    activities.forEach(a => {
      map[a.category] = (map[a.category] || 0) + (a.duration_seconds || 0);
    });
    return [
      { name: "Aplicativos", value: map.application },
      { name: "Sites", value: map.website },
    ].filter(d => d.value > 0);
  }, [activities]);

  const hourlyData = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => ({ hour: `${i}h`, duration: 0 }));
    activities.forEach(a => {
      const start = new Date(a.started_at);
      if (!isNaN(start.getTime())) {
        const h = start.getHours();
        hours[h].duration += a.duration_seconds || 0;
      }
    });
    return hours;
  }, [activities]);

  const hasHourlyData = hourlyData.some(h => h.duration > 0);
  const hasData = topApps.length > 0 || topSites.length > 0 || categoryData.length > 0;

  return (
    <div className="space-y-4 mb-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-card rounded-xl border border-border p-4">
          <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider mb-4">Top Aplicativos</h3>
          {topApps.length === 0 ? (
            <p className="text-sm text-foreground/40 text-center py-12">Sem apps no período.</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={topApps} layout="vertical" margin={{ left: 10, right: 20 }}>
                <XAxis type="number" tickFormatter={formatDuration} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 11, fill: "#475569" }} />
                <Tooltip formatter={(v) => formatDuration(v)} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="duration" fill="#E64729" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider mb-4">Top Sites</h3>
          {topSites.length === 0 ? (
            <p className="text-sm text-foreground/40 text-center py-12">Sem sites no período.</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={topSites} layout="vertical" margin={{ left: 0, right: 20 }}>
                <XAxis type="number" tickFormatter={formatDuration} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                <YAxis type="category" dataKey="shortName" width={90} tick={{ fontSize: 10, fill: "#475569" }} />
                <Tooltip formatter={(v) => formatDuration(v)} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="duration" fill="#3B82F6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider mb-4">Distribuição</h3>
          {categoryData.length === 0 ? (
            <p className="text-sm text-foreground/40 text-center py-12">Sem dados.</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={(e) => e.name} labelLine={false}>
                  {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
                </Pie>
                <Tooltip formatter={(v) => formatDuration(v)} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
      {hasHourlyData && (
        <div className="bg-card rounded-xl border border-border p-4">
          <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider mb-4">Atividade por Hora do Dia</h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={hourlyData} margin={{ left: 0, right: 10 }}>
              <XAxis dataKey="hour" tick={{ fontSize: 9, fill: "#94a3b8" }} interval={0} />
              <YAxis tickFormatter={formatDuration} tick={{ fontSize: 10, fill: "#94a3b8" }} width={45} />
              <Tooltip formatter={(v) => formatDuration(v)} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
              <Bar dataKey="duration" fill="#1E3A50" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}