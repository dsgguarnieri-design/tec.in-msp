import React from "react";
import { ShieldCheck, Eye, ClipboardList, RefreshCcw } from "lucide-react";

const BENEFITS = [
  {
    icon: ShieldCheck,
    title: "Problemas resolvidos antes de virar parada",
    text: "Monitoramos disco, memória, CPU, backup e proteção. Quando algo exige atenção, o chamado já é aberto para nossa equipe.",
  },
  {
    icon: Eye,
    title: "Transparência total",
    text: "Você acompanha seus chamados, prazos de atendimento e o histórico do que foi feito no seu ambiente.",
  },
  {
    icon: ClipboardList,
    title: "Inventário e patrimônio sempre em dia",
    text: "Equipamentos, softwares, garantias e responsáveis atualizados automaticamente, prontos para auditoria e planejamento.",
  },
  {
    icon: RefreshCcw,
    title: "Atualizações sem surpresa",
    text: "Validamos primeiro em equipamentos piloto e aplicamos nas janelas combinadas com você.",
  },
];

export default function SentixExclusive() {
  return (
    <section className="relative overflow-hidden bg-background py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <div className="font-mono-tech text-xs tracking-[0.22em] text-primary">// EXCLUSIVO TEC.IN</div>
          <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
            Não é um software à venda. É a forma como <span className="text-primary">cuidamos da sua TI</span>.
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-foreground/60 sm:text-lg">
            O Sentix foi desenvolvido pela TEC.IN MSP e é usado exclusivamente na gestão dos ambientes dos
            nossos clientes. Isso significa uma ferramenta feita para o nosso método de trabalho, evoluída a
            partir das necessidades reais de quem atendemos.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2">
          {BENEFITS.map((benefit) => (
            <article
              key={benefit.title}
              className="rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                <benefit.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="mt-5 font-heading text-lg font-bold text-foreground">{benefit.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-foreground/55">{benefit.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}