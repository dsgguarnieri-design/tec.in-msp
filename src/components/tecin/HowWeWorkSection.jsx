import React from "react";
import { Search, ClipboardList, Rocket, Activity, Award, Headset, Sparkles } from "lucide-react";

const STEPS = [
  {
    num: "01",
    icon: Search,
    title: "Diagnóstico",
    desc: "Levantamos infraestrutura, licenças, backups e riscos do seu ambiente — sem custo e sem compromisso.",
  },
  {
    num: "02",
    icon: ClipboardList,
    title: "Plano de ação",
    desc: "Priorizamos o que reduz risco e custo primeiro e registramos escopo, prazos e responsabilidades na proposta.",
  },
  {
    num: "03",
    icon: Rocket,
    title: "Implantação",
    desc: "Migramos e configuramos Microsoft 365, Azure e backup sem interromper a sua operação.",
  },
  {
    num: "04",
    icon: Activity,
    title: "Operação monitorada",
    desc: "A Sentix AI acompanha seu ambiente 24/7, com chamados, atualizações e relatórios periódicos.",
  },
];

const DIFFERENTIALS = [
  {
    icon: Award,
    title: "Especialistas certificados Microsoft",
    desc: "Liderança técnica certificada em Azure (AZ-104) e parceiros especializados em Microsoft 365 e Azure.",
  },
  {
    icon: Headset,
    title: "Sem call center",
    desc: "Você é atendido por especialistas que conhecem o seu ambiente, sem intermediários.",
  },
  {
    icon: Sparkles,
    title: "Plataforma própria",
    desc: "A Sentix AI centraliza ativos, chamados, monitoramento e backup de cada cliente.",
  },
];

export default function HowWeWorkSection() {
  return (
    <section id="como-trabalhamos" className="relative py-16 overflow-hidden bg-secondary/30 scroll-mt-20">
      <div className="absolute inset-0 grid-bg-light opacity-40" />
      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // COMO TRABALHAMOS
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
            Método do diagnóstico <span className="text-primary">à operação</span>.
          </h2>
          <p className="mt-4 text-lg text-foreground/60">
            Todo cliente passa pelo mesmo processo, com etapas claras e responsabilidade em cada uma delas.
          </p>
        </div>

        <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {STEPS.map((step) => (
            <li
              key={step.num}
              className="bg-card rounded-xl border border-border p-6 hover:border-primary/30 hover:shadow-md transition-all"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="w-11 h-11 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <step.icon className="w-5 h-5 text-primary" aria-hidden="true" />
                </div>
                <span className="font-mono-tech text-2xl font-bold text-primary/30" aria-hidden="true">
                  {step.num}
                </span>
              </div>
              <h3 className="text-lg font-heading font-bold mb-2 text-foreground">{step.title}</h3>
              <p className="text-sm text-foreground/60 leading-relaxed">{step.desc}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 grid md:grid-cols-3 gap-5">
          {DIFFERENTIALS.map((item) => (
            <div key={item.title} className="flex gap-4 rounded-xl border border-border bg-white p-5">
              <item.icon className="w-6 h-6 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h3 className="text-base font-heading font-bold text-foreground">{item.title}</h3>
                <p className="text-sm text-foreground/60 leading-relaxed mt-1">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
