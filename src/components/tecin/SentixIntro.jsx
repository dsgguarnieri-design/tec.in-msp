import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Sparkles, Activity, Brain, Bot, ShieldCheck } from "lucide-react";

const SENTIX_LOGO = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/018cc1bde_generated_image.png";

const HIGHLIGHTS = [
  { icon: Activity, label: "Inventário Automático" },
  { icon: Brain, label: "Análise Preditiva" },
  { icon: Bot, label: "Agente Inteligente" },
  { icon: ShieldCheck, label: "Gestão de Manutenções" },
];

export default function SentixIntro() {
  return (
    <section className="relative pt-36 pb-16 overflow-hidden bg-secondary/20">
      <div className="absolute inset-0 grid-bg-light opacity-40" />
      <div className="absolute top-20 right-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl" />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 mb-5">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span className="font-mono-tech text-xs text-primary font-medium tracking-wide">POWERED BY TEC.IN MSP</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight mb-5 text-foreground leading-[1.1]">
              Domine sua TI com o <span className="text-primary">Sentix IA</span>.
            </h1>

            <p className="text-lg text-foreground/60 max-w-xl mb-7 leading-relaxed">
              A inteligência operacional que a TEC.IN MSP desenvolveu para transformar a gestão dos seus ativos de TI. Inventário automático, análise preditiva e controle total — em uma única plataforma.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 mb-8">
              <Link
                to="/sentix-ia"
                className="liquid-fill relative inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors"
              >
                Conhecer o Sentix IA
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="https://wa.me/551931991671"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-md border border-border text-foreground font-semibold hover:border-primary hover:text-primary transition-colors"
              >
                Solicitar Demonstração
              </a>
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-md">
              {HIGHLIGHTS.map((h) => (
                <div key={h.label} className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <h.icon className="w-4 h-4 text-primary" />
                  </div>
                  <span className="text-xs font-medium text-foreground/70">{h.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="relative flex justify-center lg:justify-end">
            <div className="relative">
              <div className="absolute inset-0 bg-primary/10 blur-3xl rounded-full" />
              <img
                src={SENTIX_LOGO}
                alt="Sentix IA - Gestão de TI Inteligente"
                className="relative w-64 sm:w-80 h-auto drop-shadow-2xl bg-white rounded-2xl p-4"
              />
              <div className="absolute -top-4 -right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white shadow-lg border border-border">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                </span>
                <span className="font-mono-tech text-[10px] text-foreground/60 uppercase tracking-wider">Online</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}