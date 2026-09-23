import React, { useEffect } from "react";
import usePageMeta from "@/hooks/usePageMeta";
import { useLocation } from "react-router-dom";
import { ArrowRight, ShieldCheck, Activity, Zap } from "lucide-react";
import Navbar from "@/components/tecin/Navbar";
import TrustBand from "@/components/tecin/TrustBand";
import FeatureMatrix from "@/components/tecin/FeatureMatrix";
import AzureBackupSection from "@/components/tecin/AzureBackupSection";
import RecoverySimulator from "@/components/tecin/RecoverySimulator";
import HowItWorks from "@/components/tecin/HowItWorks";
import FAQ from "@/components/tecin/FAQ";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

export default function BackupGerenciado() {
  usePageMeta({
    title: "Backup em Nuvem Corporativo e Recuperação de Desastre | TEC.IN MSP",
    description: "Backup gerenciado para empresas com criptografia, opções de imutabilidade e plano de recuperação definido conforme o ambiente. Windows Server, Linux, VMware, Hyper-V e Microsoft 365.",
  });
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      document
        .getElementById(location.hash.replace("#", ""))
        ?.scrollIntoView({ behavior: "smooth" });
    }
  }, [location.hash]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Hero */}
      <section id="hero-backup" className="relative pt-56 pb-20 overflow-hidden scroll-mt-20">
        <div className="absolute inset-0 bg-gradient-to-br from-background via-background to-secondary/40" />
        <div className="absolute inset-0 grid-bg-light opacity-60" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary border border-border mb-8">
            <span className="font-mono-tech text-xs text-foreground/70 tracking-widest">
              // BACKUP GERENCIÁVEL
            </span>
          </div>
          <h1 className="text-5xl sm:text-6xl font-heading font-extrabold tracking-tight leading-[1.05] text-foreground">
            SEUS DADOS NUNCA PARAM.
            <br />
            <span className="text-primary text-glow-orange">SEU BACKUP TAMBÉM NÃO.</span>
          </h1>
          <p className="mt-6 text-lg text-foreground/60 max-w-2xl mx-auto leading-relaxed">
            Backup gerenciável corporativo, criptografado e com plano de recuperação definido após diagnóstico.
            Projetado para empresas que não podem parar.
          </p>
          <div className="mt-8">
            <a
              href="#contato"
              className="liquid-fill relative inline-flex items-center gap-2 px-7 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
            >
              Solicitar Diagnóstico Gratuito
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-foreground/50">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Criptografia AES-256</span>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              <span>RTO sob medida</span>
            </div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              <span>Monitoramento contínuo</span>
            </div>
          </div>
        </div>
      </section>

      <main id="main-content" tabIndex={-1}>
        <TrustBand />
        <FeatureMatrix />
        <AzureBackupSection />
        <RecoverySimulator />
        <HowItWorks />
        <FAQ />
        <ComplianceFooter />
      </main>

      <FloatingWhatsApp />
    </div>
  );
}