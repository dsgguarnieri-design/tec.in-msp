import React from "react";
import usePageMeta from "@/hooks/usePageMeta";
import Navbar from "@/components/tecin/Navbar";
import HeroClean from "@/components/tecin/HeroClean";
import PillarsSection from "@/components/tecin/PillarsSection";
import HowWeWorkSection from "@/components/tecin/HowWeWorkSection";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

export default function LandingV2() {
  usePageMeta({
    title: "TEC.IN MSP | Cloud Microsoft, Backup Gerenciado e Monitoramento com IA",
    description: "Consultoria de TI especializada em Microsoft 365 e Azure, backup gerenciado corporativo e monitoramento inteligente com IA. Diagnóstico gratuito.",
  });
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Cabeçalho fixo (overlay) como nas demais páginas; o hero compensa a altura dele com padding-top. */}
      <Navbar />
      <main id="main-content" tabIndex={-1}>
        <HeroClean />
        <PillarsSection />
        <HowWeWorkSection />
        <ComplianceFooter />
      </main>
      <FloatingWhatsApp />
    </div>
  );
}