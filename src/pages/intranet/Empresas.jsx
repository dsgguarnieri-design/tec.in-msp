import React from "react";
import { useNavigate } from "react-router-dom";
import DashboardClientsManager from "@/components/tecin/DashboardClientsManager";

export default function Empresas() {
  const navigate = useNavigate();

  return (
    <div data-tour="companies-page">
      <div data-tour="companies-header" className="flex items-center justify-between mb-6">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">CADASTROS</div>
          <h1 className="text-2xl font-heading font-bold text-foreground">Empresas</h1>
        </div>
        <button
          onClick={() => navigate("/intranet")}
          className="text-sm text-foreground/60 hover:text-foreground transition-colors"
        >
          ← Voltar ao Dashboard
        </button>
      </div>
      <DashboardClientsManager />
    </div>
  );
}
