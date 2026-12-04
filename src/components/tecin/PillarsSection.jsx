import React from "react";
import { Link } from "react-router-dom";
import { Cloud, Sparkles, ShieldCheck, ArrowRight } from "lucide-react";

const PILLARS = [
  {
    icon: Cloud,
    tag: "CLOUD COMPUTING",
    title: "Nuvem completa e gerenciada",
    desc: "Migração e gestão de Microsoft Azure, Microsoft 365 e nuvens privadas como um único serviço.",
    href: "/cloud",
    cta: "Conhecer Cloud",
  },
  {
    icon: Sparkles,
    tag: "SENTIX AI · EXCLUSIVO",
    title: "Gestão de TI exclusiva TEC.IN",
    desc: "Tecnologia própria que monitora seu ambiente 24/7 e dá visibilidade sobre ativos, chamados e atualizações. Só para clientes TEC.IN.",
    href: "/sentix-ia",
    cta: "Conhecer o Sentix",
  },
  {
    icon: ShieldCheck,
    tag: "BACKUP GERENCIÁVEL",
    title: "Proteção imutável de dados",
    desc: "Criptografia AES-256, cópias imutáveis anti-ransomware e plano de recuperação definido após diagnóstico.",
    href: "/backup",
    cta: "Conhecer Backup",
  },
];

export default function PillarsSection() {
  return (
    <section id="solucoes" className="relative py-16 overflow-hidden">
      <div className="absolute inset-0 grid-bg-light opacity-40" />
      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // SOLUÇÕES ESSENCIAIS
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
            Três pilares. <span className="text-primary">Um único parceiro.</span>
          </h2>
          <p className="mt-4 text-lg text-foreground/60">
            Cloud Computing, Sentix AI e Backup Gerenciável para sua operação nunca parar.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {PILLARS.map((pillar) => (
            <div
              key={pillar.tag}
              className="group bg-white rounded-xl border border-border p-7 hover:border-primary/30 hover:shadow-lg transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mb-5 group-hover:bg-primary group-hover:border-primary transition-colors">
                <pillar.icon className="w-6 h-6 text-primary group-hover:text-white transition-colors" />
              </div>
              <div className="font-mono-tech text-xs text-primary/70 tracking-wider mb-2">{pillar.tag}</div>
              <h3 className="text-xl font-heading font-bold mb-3 text-foreground">{pillar.title}</h3>
              <p className="text-sm text-foreground/60 leading-relaxed mb-5">{pillar.desc}</p>
              {pillar.href.startsWith("/") ? (
                <Link
                  to={pillar.href}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                >
                  {pillar.cta} <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <a
                  href={pillar.href}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                >
                  {pillar.cta} <ArrowRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}