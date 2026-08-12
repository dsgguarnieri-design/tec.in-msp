import React, { useMemo } from "react";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { DollarSign, TrendingDown, ShieldCheck, ShieldAlert, Boxes } from "lucide-react";
import { CATEGORY_LABELS, STATUS_LABELS, computeDepreciation, warrantyStatus, formatBRL } from "@/utils/patrimonio";

const PIE_COLORS = ["#ef4b3f", "#2563eb", "#16a34a", "#f59e0b", "#9333ea", "#0891b2", "#dc2626", "#65a30d", "#7c3aed", "#ea580c", "#64748b"];

export default function PatrimonioSummary({ items, activeMetric, onSelectMetric }) {
  const stats = useMemo(() => {
    let totalAcquisition = 0;
    let totalCurrent = 0;
    let warrantyOk = 0;
    let warrantyAlert = 0;
    const byCategory = {};
    const byStatus = {};
    for (const it of items || []) {
      totalAcquisition += Number(it.purchase_value) || 0;
      const dep = computeDepreciation(it);
      totalCurrent += dep ? dep.currentValue : (Number(it.purchase_value) || 0);
      const w = warrantyStatus(it);
      if (w) {
        if (w.status === "expired" || w.status === "critical") warrantyAlert++;
        else warrantyOk++;
      }
      byCategory[it.category] = (byCategory[it.category] || 0) + 1;
      byStatus[it.status] = (byStatus[it.status] || 0) + 1;
    }
    return {
      total: (items || []).length,
      totalAcquisition,
      totalCurrent,
      totalDepreciated: totalAcquisition - totalCurrent,
      warrantyOk,
      warrantyAlert,
      byCategory: Object.entries(byCategory).map(([k, v]) => ({ name: CATEGORY_LABELS[k] || k, value: v })),
      byStatus: Object.entries(byStatus).map(([k, v]) => ({ name: STATUS_LABELS[k] || k, value: v })),
    };
  }, [items]);

  const cards = [
    { key: "all", label: "Itens cadastrados", value: stats.total, icon: Boxes, color: "text-primary" },
    { key: "withValue", label: "Valor de aquisição", value: formatBRL(stats.totalAcquisition), icon: DollarSign, color: "text-blue-600 dark:text-blue-400" },
    { key: "depreciated", label: "Valor depreciado atual", value: formatBRL(stats.totalCurrent), icon: TrendingDown, color: "text-amber-600 dark:text-amber-400" },
    { key: "warrantyOk", label: "Em garantia", value: stats.warrantyOk, icon: ShieldCheck, color: "text-green-600 dark:text-green-400" },
    { key: "warrantyAlert", label: "Garantia vencendo/vencida", value: stats.warrantyAlert, icon: ShieldAlert, color: "text-red-600 dark:text-red-400" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {cards.map((c) => {
          const Icon = c.icon;
          const active = activeMetric === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => onSelectMetric?.(active ? "" : c.key)}
              title={active ? "Remover filtro" : `Filtrar: ${c.label}`}
              className={`bg-card border rounded-lg p-3 flex items-center gap-2.5 text-left transition hover:border-primary/40 hover:shadow-sm ${active ? "border-primary ring-1 ring-primary/30" : "border-border"}`}
            >
              <Icon className={`w-5 h-5 shrink-0 ${c.color}`} />
              <div className="min-w-0">
                <div className="text-[11px] text-foreground/50 truncate">{c.label}</div>
                <div className="text-base font-bold text-foreground truncate">{c.value}</div>
              </div>
            </button>
          );
        })}
      </div>
      {stats.total > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-card border border-border rounded-lg p-4">
            <h3 className="text-sm font-semibold mb-3 text-foreground">Por categoria</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={stats.byCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {stats.byCategory.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="bg-card border border-border rounded-lg p-4">
            <h3 className="text-sm font-semibold mb-3 text-foreground">Por status</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={stats.byStatus}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" fill="#ef4b3f" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}