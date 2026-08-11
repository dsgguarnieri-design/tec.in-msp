import React from "react";
import { useAuth } from "@/lib/AuthContext";
import BitdefenderPanel from "@/components/tecin/BitdefenderPanel";
import IncidentsPanel from "@/components/tecin/IncidentsPanel";
import BlocklistPanel from "@/components/tecin/BlocklistPanel";
import UnderConstruction from "@/components/tecin/UnderConstruction";

export default function Seguranca() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  if (!isAdmin) {
    return <UnderConstruction title="Centro de Segurança" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// SEGURANÇA</div>
        <h1 className="text-2xl font-heading font-bold text-foreground">Centro de Segurança</h1>
        <p className="text-sm text-foreground/60 mt-1">Monitoramento de proteção de endpoints Bitdefender GravityZone</p>
      </div>
      <BitdefenderPanel />
      <IncidentsPanel />
      <BlocklistPanel />
    </div>
  );
}