import React, { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import PoweredByBadge from "@/components/tecin/PoweredByBadge";
import ServiceQueuePanel from "@/components/tecin/ServiceQueuePanel";
import DashboardKpiBar from "@/components/tecin/DashboardKpiBar";
import DashboardSecuritySummary from "@/components/tecin/DashboardSecuritySummary";
import DashboardClientsSummary from "@/components/tecin/DashboardClientsSummary";
import DashboardSlaWidget from "@/components/tecin/DashboardSlaWidget";
import DashboardBackupWidget from "@/components/tecin/DashboardBackupWidget";
import DashboardAssetsWidget from "@/components/tecin/DashboardAssetsWidget";
import DashboardClientsManager from "@/components/tecin/DashboardClientsManager";
import DraggableWidgetGrid from "@/components/tecin/DraggableWidgetGrid";

export default function IntranetDashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [clientsExpanded, setClientsExpanded] = useState(false);

  const handleExpandClients = () => {
    setClientsExpanded(true);
    setTimeout(() => {
      document.getElementById("empresas-manager")?.scrollIntoView({ behavior: "smooth" });
    }, 50);
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">GESTÃO DA EMPRESA</div>
          <h1 className="text-2xl font-heading font-bold text-foreground">Painel Sentix IA</h1>
          <div className="mt-2 w-full flex justify-center">
            <PoweredByBadge />
          </div>
        </div>
      </div>

      {isAdmin && <DashboardKpiBar />}

      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <div className="lg:col-span-2">
            <ServiceQueuePanel />
          </div>
          <DraggableWidgetGrid
          id="sidebar"
          direction="vertical"
          widgets={[
            { id: "security", element: <DashboardSecuritySummary /> },
            { id: "clients", element: <DashboardClientsSummary onShowAll={handleExpandClients} /> },
          ]}
        />
        </div>
      )}

      {isAdmin && (
        <DraggableWidgetGrid
          id="widgets-row"
          direction="horizontal"
          className="mb-8"
          widgets={[
            { id: "sla", element: <DashboardSlaWidget /> },
            { id: "backup", element: <DashboardBackupWidget /> },
            { id: "assets", element: <DashboardAssetsWidget /> },
          ]}
        />
      )}

      {isAdmin && clientsExpanded && (
        <div id="empresas-manager">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-heading font-bold text-foreground">Gestão de Empresas</h2>
            <button
              onClick={() => setClientsExpanded(false)}
              className="text-xs text-foreground/50 hover:text-foreground transition-colors"
            >
              Ocultar ✕
            </button>
          </div>
          <DashboardClientsManager />
        </div>
      )}

      {!isAdmin && <DashboardClientsManager />}
    </div>
  );
}