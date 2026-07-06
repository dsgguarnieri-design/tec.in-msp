import React from "react";
import { Lock, RefreshCw, ShieldCheck, ArrowRight, Activity } from "lucide-react";

const HERO_IMG = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/37dd66f35_generated_d7f185ae.png";

const STATUS_ITEMS = [
  { icon: Lock, label: "Criptografado", sub: "AES-256", status: "active" },
  { icon: RefreshCw, label: "Redundante", sub: "3 cópias", status: "active" },
  { icon: ShieldCheck, label: "Recuperável", sub: "RTO < 1h", status: "active" },
];

export default function Hero() {
  return (
    <section className="relative min-h-screen flex items-center overflow-hidden pt-24">
      {/* Background image with overlay */}
      <div className="absolute inset-0">
        <img src={HERO_IMG} alt="Data Core" className="w-full h-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/80 to-background" />
        <div className="absolute inset-0 grid-bg opacity-30" />
      </div>

      {/* Data Rails */}
      <div className="absolute inset-0 flex justify-center pointer-events-none">
        {[15, 38, 62, 85].map((pos) => (
          <div
            key={pos}
            className="absolute top-0 bottom-0 w-px data-rail"
            style={{ left: `${pos}%` }}
          />
        ))}
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 w-full">
        <div className="max-w-3xl">
          {/* Status badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass-gauge mb-8">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyber-mint opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-cyber-mint" />
            </span>
            <span className="font-mono-tech text-xs text-cyber-mint tracking-widest">
              SISTEMA OPERACIONAL · 100% UPTIME
            </span>
          </div>

          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-heading font-extrabold tracking-tight leading-[1.05]">
            SEUS DADOS,
            <br />
            <span className="text-signal text-glow-signal">IMORTALIZADOS.</span>
          </h1>

          <p className="mt-6 text-lg text-muted-foreground max-w-xl leading-relaxed">
            Arquitetura de backup em nuvem corporativa da <strong className="text-foreground">TEC.IN MSP</strong>,
            construída sobre a plataforma MSP360. Resiliência invisível que protege,
            criptografa e recupera cada byte do seu negócio — sem interrupções.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-4">
            <a
              href="#contato"
              className="liquid-fill relative inline-flex items-center gap-2 px-7 py-3.5 rounded-md bg-signal text-white font-semibold hover:bg-signal-glow transition-colors signal-pulse"
            >
              Solicitar Auditoria de Conectividade
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="#plataforma"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-md border border-border text-foreground font-semibold hover:border-signal hover:text-signal transition-colors"
            >
              Explorar Plataforma
            </a>
          </div>

          {/* Health Monitor UI */}
          <div className="mt-12 glass-gauge rounded-xl p-5 max-w-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-signal" />
                <span className="font-mono-tech text-xs text-muted-foreground tracking-widest">
                  MONITOR DE SAÚDE · TEMPO REAL
                </span>
              </div>
              <span className="font-mono-tech text-xs text-cyber-mint">● ONLINE</span>
            </div>

            {/* Pulse line */}
            <div className="relative h-8 mb-5 overflow-hidden rounded">
              <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 400 32">
                <polyline
                  points="0,16 40,16 50,8 60,24 70,16 120,16 130,4 140,28 150,16 200,16 210,10 220,22 230,16 280,16 290,6 300,26 310,16 400,16"
                  fill="none"
                  stroke="hsl(var(--signal))"
                  strokeWidth="1.5"
                  className="pulse-line"
                />
              </svg>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {STATUS_ITEMS.map((item) => (
                <div key={item.label} className="rounded-lg border border-border bg-obsidian-light/50 p-3">
                  <item.icon className="w-4 h-4 text-signal mb-2" />
                  <div className="text-sm font-semibold text-foreground">{item.label}</div>
                  <div className="font-mono-tech text-xs text-muted-foreground">{item.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}