import React from "react";
import { BadgeCheck, MessagesSquare, LayoutDashboard } from "lucide-react";

const STEPS = [
  {
    num: "01",
    title: "Diagnóstico",
    desc: "Levantamos infraestrutura, licenças, backups e riscos do seu ambiente — sem custo e sem compromisso.",
  },
  {
    num: "02",
    title: "Plano de ação",
    desc: "Priorizamos o que reduz risco e custo primeiro e registramos escopo, prazos e responsabilidades na proposta.",
  },
  {
    num: "03",
    title: "Implantação",
    desc: "Migramos e configuramos Microsoft 365, Azure e backup sem interromper a sua operação.",
  },
  {
    num: "04",
    title: "Operação monitorada",
    desc: "O Sentix AI acompanha seu ambiente 24/7, com chamados, atualizações e relatórios periódicos.",
  },
];

const DIFFERENTIALS = [
  {
    icon: BadgeCheck,
    title: "Especialistas certificados Microsoft",
    desc: "Liderança técnica certificada em Azure (AZ-104) e parceiros especializados em Microsoft 365 e Azure.",
  },
  {
    icon: MessagesSquare,
    title: "Sem call center",
    desc: "Você é atendido por especialistas que conhecem o seu ambiente, sem intermediários.",
  },
  {
    icon: LayoutDashboard,
    title: "Tecnologia exclusiva",
    desc: "O Sentix AI, desenvolvido pela TEC.IN, acompanha o ambiente de cada cliente 24/7. Ele não é vendido separadamente.",
  },
];

export default function HowWeWork() {
  return (
    <section className="relative py-16 overflow-hidden">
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

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {STEPS.map((step) => (
            <div
              key={step.num}
              className="group bg-white rounded-xl border border-border p-7 hover:border-primary/30 hover:shadow-lg transition-all duration-300"
            >
              <div className="font-mono-tech text-2xl font-bold text-primary/40 mb-4">{step.num}</div>
              <h3 className="text-xl font-heading font-bold mb-3 text-foreground">{step.title}</h3>
              <p className="text-sm text-foreground/60 leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-3 gap-6 mt-8">
          {DIFFERENTIALS.map((item) => (
            <div
              key={item.title}
              className="group bg-white rounded-xl border border-border p-7 hover:border-primary/30 hover:shadow-lg transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mb-5 group-hover:bg-primary group-hover:border-primary transition-colors">
                <item.icon className="w-6 h-6 text-primary group-hover:text-white transition-colors" />
              </div>
              <h3 className="text-lg font-heading font-bold mb-2 text-foreground">{item.title}</h3>
              <p className="text-sm text-foreground/60 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}