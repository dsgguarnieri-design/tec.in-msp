import React from "react";
import { FlaskConical, X } from "lucide-react";
import { useDemoMode } from "@/contexts/DemoModeContext";

export default function DemoBanner() {
  const { demoMode, disable, setDemoPanelOpen } = useDemoMode();
  if (!demoMode) return null;

  return (
    <div className="sticky top-0 z-50 bg-amber-500 text-white px-4 py-1.5 flex items-center justify-center gap-3 text-sm font-semibold shadow-md">
      <FlaskConical className="w-4 h-4 shrink-0" />
      <span>MODO DEMONSTRAÇÃO — dados de teste isolados da produção</span>
      <button onClick={() => setDemoPanelOpen(true)} className="ml-2 rounded-md bg-white/20 hover:bg-white/30 px-2.5 py-0.5 text-xs font-bold transition-colors">
        Gerenciar
      </button>
      <button onClick={disable} className="ml-1 rounded-md bg-white/20 hover:bg-white/30 px-2.5 py-0.5 text-xs font-bold transition-colors">
        Sair do demo
      </button>
    </div>
  );
}