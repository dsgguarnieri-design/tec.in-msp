import React from "react";
import { useAuth } from "@/lib/AuthContext";
import { Shield } from "lucide-react";
import BitdefenderPanel from "@/components/tecin/BitdefenderPanel";
import IncidentsPanel from "@/components/tecin/IncidentsPanel";
import BlocklistPanel from "@/components/tecin/BlocklistPanel";

export default function MobileSeguranca() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  if (!isAdmin) {
    return (
      <div className="text-center py-12">
        <Shield className="w-10 h-10 text-foreground/20 mx-auto mb-3" />
        <p className="text-sm text-foreground/50">Acesso restrito ao Centro de Segurança.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-0.5">// SEGURANÇA</div>
        <h1 className="text-xl font-heading font-bold text-foreground">Centro de Segurança</h1>
        <p className="text-xs text-foreground/60 mt-0.5">Monitoramento de endpoints Bitdefender</p>
      </div>
      <IncidentsPanel />
      <BitdefenderPanel />
      <BlocklistPanel />
    </div>
  );
}