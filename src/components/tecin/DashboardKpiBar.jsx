import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Ticket, ShieldAlert, Users, ShieldCheck, Loader2 } from "lucide-react";

export default function DashboardKpiBar() {
  const [kpis, setKpis] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadKpis = async () => {
      try {
        const [openTix, inProgressTix, reopenedTix, assets, clients] = await Promise.all([
          base44.entities.SupportTicket.filter({ status: "open" }, "-created_date", 200),
          base44.entities.SupportTicket.filter({ status: "in_progress" }, "-created_date", 200),
          base44.entities.SupportTicket.filter({ status: "reopened" }, "-created_date", 200),
          base44.entities.Asset.list("-av_last_sync", 500),
          base44.entities.Client.list("-updated_date", 200),
        ]);

        setKpis({
          openTickets: openTix.length + inProgressTix.length + reopenedTix.length,
          atRisk: assets.filter(a => a.av_endpoint_id && a.av_protection_status === "at_risk").length,
          activeClients: clients.filter(c => c.status !== "inactive").length,
          protectedCount: assets.filter(a => a.av_endpoint_id && a.av_protection_status === "protected").length,
          totalEndpoints: assets.filter(a => a.av_endpoint_id).length,
        });
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadKpis();
    const unsubTicket = base44.entities.SupportTicket.subscribe(loadKpis);
    const unsubAsset = base44.entities.Asset.subscribe(loadKpis);
    const unsubClient = base44.entities.Client.subscribe(loadKpis);
    return () => { unsubTicket(); unsubAsset(); unsubClient(); };
  }, []);

  const cards = [
    { label: "Chamados Abertos", value: kpis?.openTickets ?? 0, icon: Ticket, iconColor: "text-primary", bg: "bg-primary/10" },
    { label: "Endpoints em Risco", value: kpis?.atRisk ?? 0, icon: ShieldAlert, iconColor: "text-amber-600", bg: "bg-amber-50" },
    { label: "Clientes Ativos", value: kpis?.activeClients ?? 0, icon: Users, iconColor: "text-foreground", bg: "bg-secondary" },
    { label: "Endpoints Protegidos", value: kpis ? `${kpis.protectedCount}/${kpis.totalEndpoints}` : "0/0", icon: ShieldCheck, iconColor: "text-green-600", bg: "bg-green-50" },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
      {cards.map(card => {
        const Icon = card.icon;
        return (
          <div key={card.label} className="bg-white rounded-lg border border-border p-4">
            <div className="flex items-center justify-between mb-1">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${card.bg}`}>
                <Icon className={`w-4.5 h-4.5 ${card.iconColor}`} />
              </div>
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin text-foreground/30" />
              ) : (
                <span className="text-2xl font-heading font-bold text-foreground">{card.value}</span>
              )}
            </div>
            <p className="text-xs font-medium text-foreground/60">{card.label}</p>
          </div>
        );
      })}
    </div>
  );
}