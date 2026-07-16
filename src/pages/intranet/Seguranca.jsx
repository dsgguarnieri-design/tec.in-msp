import React from "react";
import BitdefenderPanel from "@/components/tecin/BitdefenderPanel";
import IncidentsPanel from "@/components/tecin/IncidentsPanel";

export default function Seguranca() {
  return (
    <div className="space-y-6">
      <div>
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// SEGURANÇA</div>
        <h1 className="text-2xl font-heading font-bold text-foreground">Centro de Segurança</h1>
        <p className="text-sm text-foreground/60 mt-1">Monitoramento de proteção de endpoints Bitdefender GravityZone</p>
      </div>
      <IncidentsPanel />
      <BitdefenderPanel />
    </div>
  );
}