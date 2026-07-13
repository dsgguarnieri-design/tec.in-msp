import React from "react";
import { ArrowRight, ShieldCheck, Activity, Zap } from "lucide-react";

const HERO_IMG = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/37dd66f35_generated_d7f185ae.png";

export default function HeroClean() {
  return (
    <section id="hero-backup" className="relative min-h-[90vh] flex items-center overflow-hidden pt-28 sm:pt-32 lg:pt-36 scroll-mt-20">
      <div className="absolute inset-0 bg-gradient-to-br from-white via-white to-secondary/40" />
      <div className="absolute inset-0 grid-bg-light opacity-50" />
      <div
        className="absolute top-0 right-0 w-1/2 h-full opacity-10 bg-cover bg-center"
        style={{ backgroundImage: `url(${HERO_IMG})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-l from-transparent via-transparent to-white" />

      <div className="relative z-10 max-w-7xl mx-auto px-6 w-full">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary border border-border mb-6">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
            </span>
            <span className="font-mono-tech text-xs text-foreground/70 tracking-widest">
              Confidencialidade, Integridade e Disponibilidade
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-heading font-extrabold tracking-tight leading-[1.08] text-foreground">
            Seus dados nunca param.
            <br />
            <span className="text-primary text-glow-orange">Seu backup também não.</span>
          </h1>

          <p className="mt-4 text-base sm:text-lg text-foreground/60 max-w-xl leading-relaxed">
            Backup em nuvem corporativo, criptografado e recuperável em menos de 1 hora.
            Projetado para empresas que não podem parar.
          </p>

          <div className="mt-7 flex flex-col sm:flex-row gap-3">
            <a
              href="#contato"
              className="liquid-fill relative inline-flex items-center gap-2 px-7 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
            >
              Solicitar Auditoria
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="#plataforma"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-md border border-border text-foreground font-semibold hover:border-primary hover:text-primary transition-colors"
            >
              Ver Plataformas
            </a>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-foreground/50">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Criptografia AES-256</span>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" />
              <span>RTO &lt; 1h</span>
            </div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              <span>99.9% uptime</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}