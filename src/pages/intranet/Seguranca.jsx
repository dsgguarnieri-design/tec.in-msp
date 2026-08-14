import React from "react";
import { usePermission } from "@/hooks/usePermission";
import BitdefenderPanel from "@/components/tecin/BitdefenderPanel";
import IncidentsPanel from "@/components/tecin/IncidentsPanel";
import BlocklistPanel from "@/components/tecin/BlocklistPanel";
import UnderConstruction from "@/components/tecin/UnderConstruction";

export default function Seguranca() {
  const { can } = usePermission();
  const canRead = can("security.read");

  if (!canRead) {
    return <UnderConstruction title="Centro de Segurança" />;
  }

  return (
    <div data-tour="security-page" className="space-y-6">
      <div data-tour="security-header">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// SEGURANÇA</div>
        <h1 className="text-2xl font-heading font-bold text-foreground">Centro de Segurança</h1>
        <p className="text-sm text-foreground/60 mt-1">Monitoramento de proteção de endpoints Bitdefender GravityZone</p>
      </div>
      <div data-tour="security-protection"><BitdefenderPanel /></div>
      <div data-tour="security-incidents"><IncidentsPanel /></div>
      <div data-tour="security-blocklist"><BlocklistPanel /></div>
    </div>
  );
}
