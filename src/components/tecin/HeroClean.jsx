import React from "react";
import { ArrowRight, ShieldCheck, Cloud, Sparkles } from "lucide-react";

const HERO_IMG = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/37dd66f35_generated_d7f185ae.png";
const CONSULTANT_PHOTO = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/220fbe63e_linkdin1.PNG";

export default function HeroClean() {
  return (
    <section id="hero-backup" className="relative overflow-hidden py-16 sm:py-20 lg:py-24 scroll-mt-20">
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
              Cloud Computing · Sentix AI · Backup Gerenciável
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-heading font-extrabold tracking-tight leading-[1.08] text-foreground">
            A nuvem que impulsiona.
            <br />
            <span className="text-primary text-glow-orange">A IA que organiza. O backup que protege.</span>
          </h1>

          <p className="mt-4 text-base sm:text-lg text-foreground/60 max-w-xl leading-relaxed">
            Cloud Computing com Azure e Microsoft 365, gestão de TI com a plataforma
            própria Sentix AI e backup gerenciável imutável — as três soluções
            essenciais para sua empresa nunca parar.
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
              href="#solucoes"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-md border border-border text-foreground font-semibold hover:border-primary hover:text-primary transition-colors"
            >
              Conhecer os Pilares
            </a>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-foreground/50">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Criptografia AES-256</span>
            </div>
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-primary" />
              <span>Azure · Microsoft 365 · Nuvens privadas</span>
            </div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span>Sentix AI · Gestão de TI própria</span>
            </div>
          </div>

          <div className="mt-8 flex items-center gap-3 rounded-xl border border-border bg-white/80 backdrop-blur-sm p-3 pr-5 max-w-md shadow-sm">
            <img
              src={CONSULTANT_PHOTO}
              alt="Douglas de Souza Guarnieri"
              className="w-12 h-12 rounded-full object-cover border border-border"
            />
            <div>
              <div className="text-sm font-semibold text-foreground">
                Atendimento direto com Douglas Guarnieri
              </div>
              <div className="text-xs text-foreground/50">
                Consultor especialista · 18 anos de experiência em TI
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}