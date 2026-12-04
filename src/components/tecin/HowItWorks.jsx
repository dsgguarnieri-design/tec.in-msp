import React from "react";
import { Search, FileText, Rocket, Activity } from "lucide-react";

const STEPS = [
  { num: "01", icon: Search, title: "Diagnóstico Gratuito", desc: "Avaliamos sua infraestrutura atual, identificamos vulnerabilidades e mapeamos o volume de dados a ser protegido." },
  { num: "02", icon: FileText, title: "Proposta Personalizada", desc: "Desenhamos uma política de backup sob medida, com retenção, frequência e plataformas adequadas ao seu cenário." },
  { num: "03", icon: Rocket, title: "Implementação", desc: "Configuramos e integramos o backup em toda sua infraestrutura sem interromper sua operação, com acompanhamento direto de um especialista." },
  { num: "04", icon: Activity, title: "Monitoramento 24/7", desc: "Monitoramos continuamente, enviamos relatórios automáticos e garantimos que seus backups funcionem quando precisar." },
];

export default function HowItWorks() {
  return (
    <section className="relative py-16 overflow-hidden bg-secondary/30">
      <div className="absolute inset-0 grid-bg-light opacity-40" />
      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // COMO FUNCIONA
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
            Do diagnóstico ao <span className="text-primary">monitoramento contínuo</span>.
          </h2>
          <p className="mt-4 text-lg text-foreground/60">
            Um processo simples e transparente para proteger seus dados em 4 etapas.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS.map((step, idx) => (
            <div key={step.num} className="relative bg-white rounded-xl border border-border p-6 hover:border-primary/30 hover:shadow-md transition-all">
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <step.icon className="w-6 h-6 text-primary" />
                </div>
                <span className="font-mono-tech text-3xl font-bold text-primary/20">{step.num}</span>
              </div>
              <h3 className="text-lg font-heading font-bold mb-2 text-foreground">{step.title}</h3>
              <p className="text-sm text-foreground/60 leading-relaxed">{step.desc}</p>
              {idx < STEPS.length - 1 && (
                <div className="hidden lg:block absolute top-1/2 -right-2.5 w-5 h-px bg-border" />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}