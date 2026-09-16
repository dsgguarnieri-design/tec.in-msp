import React, { useState } from "react";
import usePageMeta from "@/hooks/usePageMeta";
import { Link } from "react-router-dom";
import { ArrowRight, Briefcase, Cloud } from "lucide-react";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";
import Microsoft365Tab from "@/components/tecin/cloud/Microsoft365Tab";
import AzureTab from "@/components/tecin/cloud/AzureTab";

const TABS = [
  { key: "m365", label: "Microsoft 365", tagline: "Licenças e produtividade", icon: Briefcase },
  { key: "azure", label: "Microsoft Azure", tagline: "Infraestrutura em nuvem", icon: Cloud },
];

export default function CloudComputing() {
  usePageMeta({
    title: "Cloud Computing Microsoft 365 e Azure | TEC.IN MSP",
    description: "Licenciamento Microsoft 365 (CSP), migração e gestão de infraestrutura Microsoft Azure: VMs, storage, Azure Backup e Azure Arc com consultoria especializada. Diagnóstico gratuito.",
  });
  const [tab, setTab] = useState("azure");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-56 pb-20 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-white via-white to-secondary/40" />
        <div className="absolute inset-0 grid-bg-light opacity-60" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary border border-border mb-8">
            <span className="font-mono-tech text-xs text-foreground/70 tracking-widest">
              // CLOUD COMPUTING · PARCEIRO REVENDEDOR MICROSOFT (CSP)
            </span>
          </div>
          <h1 className="text-5xl sm:text-6xl font-heading font-extrabold tracking-tight leading-[1.05] text-foreground">
            A NUVEM CERTA
            <br />
            <span className="text-primary text-glow-orange">PARA SUA EMPRESA</span>
          </h1>
          <p className="mt-6 text-lg text-foreground/60 max-w-2xl mx-auto leading-relaxed">
            Licenciamento Microsoft 365 e infraestrutura Microsoft Azure: eu cuido da
            licença, da migração e da gestão de ponta a ponta pela TEC.IN MSP.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="#contato"
              className="liquid-fill relative inline-flex items-center gap-2 px-7 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
            >
              Solicitar Diagnóstico Gratuito
              <ArrowRight className="w-4 h-4" />
            </a>
            <Link
              to="/backup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-md border border-border text-foreground font-semibold hover:border-primary hover:text-primary transition-colors"
            >
              Conhecer Backup Gerenciável
            </Link>
          </div>
        </div>
      </section>

      {/* Sub-tab selector */}
      <div className="relative z-10 max-w-3xl mx-auto px-6 -mt-6 mb-4">
        <div className="grid grid-cols-2 gap-3" role="tablist" aria-label="Serviços de nuvem">
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`group flex flex-col items-center gap-1 rounded-xl border p-4 sm:p-5 transition-all ${
                  active
                    ? "border-primary bg-white shadow-md"
                    : "border-border bg-white hover:border-primary/40"
                }`}
              >
                <div className="flex items-center gap-2">
                  <t.icon className={`w-4 h-4 ${active ? "text-primary" : "text-foreground/50"}`} />
                  <span className={`font-heading font-bold text-sm sm:text-base ${active ? "text-foreground" : "text-foreground/60"}`}>
                    {t.label}
                  </span>
                </div>
                <span className="text-xs text-foreground/50">{t.tagline}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === "m365" ? <Microsoft365Tab /> : <AzureTab />}

      {/* Trademark disclaimer */}
      <p className="max-w-3xl mx-auto px-6 py-10 text-center text-[11px] leading-relaxed text-foreground/40 font-mono-tech">
        Microsoft, Microsoft 365, Microsoft Azure e Copilot são marcas registradas da Microsoft Corporation.
        A TEC.IN MSP é uma parceira revendedora independente (CSP) e não é afiliada, patrocinada ou endossada pela Microsoft.
      </p>

      <FloatingWhatsApp />
      <ComplianceFooter />
    </div>
  );
}