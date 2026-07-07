import React from "react";
import { Palette, Users, BadgeDollarSign, CalendarClock, ArrowRight, CheckCircle2 } from "lucide-react";

const BENEFITS = [
  {
    icon: Palette,
    title: "Personalize com sua marca",
    desc: "Sua identidade visual no portal, aplicativo e comunicações. Marca própria em todo o ecossistema.",
  },
  {
    icon: Users,
    title: "Clientes ilimitados",
    desc: "Cadastre quantos clientes precisar, sem cobrança adicional por conta. Escale sem surpresas no orçamento.",
  },
  {
    icon: BadgeDollarSign,
    title: "Sem custo com licenciamento",
    desc: "Sem cobrança por dispositivo, usuário ou servidor protegido. Previsibilidade total na operação.",
  },
  {
    icon: CalendarClock,
    title: "Contrato mensal sem fidelidade",
    desc: "Cresça ou ajuste sua operação quando precisar. Sem amarras, sem multas, sem burocracia.",
  },
];

export default function MSPBenefits() {
  return (
    <section id="msp" className="relative py-28 overflow-hidden bg-secondary/30">
      <div className="absolute inset-0 grid-bg-light opacity-40" />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // PARA MSPs E PRESTADORES DE SERVIÇOS
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight leading-tight text-foreground">
            Feito para quem
            <span className="text-primary"> escala proteção</span>.
          </h2>
          <p className="mt-4 text-lg text-foreground/60">
            Uma plataforma pensada para provedores que desejam escalar a oferta de backup corporativo
            com previsibilidade, flexibilidade e marca própria.
          </p>
        </div>

        {/* Benefits grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-16">
          {BENEFITS.map((benefit) => (
            <div
              key={benefit.title}
              className="group bg-white rounded-xl border border-border p-7 hover:border-primary/30 hover:shadow-lg transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mb-5 group-hover:bg-primary group-hover:border-primary transition-colors">
                <benefit.icon className="w-6 h-6 text-primary group-hover:text-white transition-colors" />
              </div>
              <h3 className="text-lg font-heading font-bold mb-3 text-foreground">{benefit.title}</h3>
              <p className="text-sm text-foreground/60 leading-relaxed">{benefit.desc}</p>
            </div>
          ))}
        </div>

        {/* CTA banner */}
        <div className="bg-foreground rounded-2xl p-10 lg:p-12 text-white relative overflow-hidden">
          <div className="absolute inset-0 opacity-5"
            style={{
              backgroundImage: `linear-gradient(hsla(0,0%,100%,0.08) 1px, transparent 1px), linear-gradient(90deg, hsla(0,0%,100%,0.08) 1px, transparent 1px)`,
              backgroundSize: "32px 32px",
            }}
          />
          <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8">
            <div className="max-w-2xl">
              <h3 className="text-2xl sm:text-3xl font-heading font-bold mb-3">
                Pronto para elevar o nível da proteção dos seus clientes?
              </h3>
              <p className="text-white/60 text-sm">
                Ofereça backup corporativo com sua própria marca, sem custos de licenciamento,
                sem fidelidade e com gerenciamento centralizado.
              </p>
            </div>
            <a
              href="https://wa.me/551931991671"
              target="_blank"
              rel="noopener noreferrer"
              className="liquid-fill relative inline-flex items-center gap-2 px-7 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse whitespace-nowrap"
            >
              Fale com um especialista
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}