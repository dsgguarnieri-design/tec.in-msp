import React from "react";
import { Linkedin, MessageCircle } from "lucide-react";

const PHOTO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/220fbe63e_linkdin1.PNG";
const LINKEDIN_PESSOAL = "https://www.linkedin.com/in/douglas-guarnieri/";
const LINKEDIN_EMPRESA = "https://www.linkedin.com/company/tecinmsp";

const HIGHLIGHTS = [
  { value: "18 anos", label: "de experiência em TI" },
  { value: "1 especialista", label: "do diagnóstico à entrega" },
  { value: "24/7", label: "monitoramento pela Sentix AI" },
];

export default function ConsultantProfile() {
  return (
    <section id="especialista" className="relative py-16 overflow-hidden bg-white">
      <div className="absolute inset-0 grid-bg-light opacity-40" />
      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="grid lg:grid-cols-3 gap-10 lg:gap-14 items-center">
          {/* Photo */}
          <div className="max-w-xs mx-auto lg:mx-0 w-full">
            <div className="rounded-2xl border border-border overflow-hidden shadow-sm bg-white">
              <img
                src={PHOTO_URL}
                alt="Douglas de Souza Guarnieri, consultor especialista em TI"
                className="w-full aspect-square object-cover"
                loading="lazy"
              />
            </div>
          </div>

          {/* Content */}
          <div className="lg:col-span-2">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-3">
              // ATENDIMENTO DIRETO COM O ESPECIALISTA
            </div>
            <h2 className="text-3xl sm:text-4xl font-heading font-bold tracking-tight mb-4 text-foreground">
              Você fala direto com quem resolve.
            </h2>
            <p className="text-base sm:text-lg text-foreground/60 leading-relaxed mb-4">
              Sou <strong className="text-foreground font-semibold">Douglas de Souza Guarnieri</strong>,
              consultor especialista com <strong className="text-foreground font-semibold">18 anos de
              experiência em TI</strong>. Aqui não existe time anônimo ou intermediário: quem analisa,
              desenha e entrega sua solução sou eu — do primeiro diagnóstico à manutenção diária.
            </p>
            <p className="text-base text-foreground/60 leading-relaxed mb-8">
              E quando eu não estou diante da tela, a <strong className="text-foreground font-semibold">Sentix AI</strong> está:
              a plataforma de IA que desenvolvi para monitorar, automatizar e documentar sua
              infraestrutura 24 horas por dia. A profundidade de um especialista sênior, com a
              constância de um sistema que nunca dorme.
            </p>

            <div className="grid grid-cols-3 gap-4 mb-8">
              {HIGHLIGHTS.map((item) => (
                <div key={item.value} className="rounded-xl border border-border bg-secondary/30 p-4 text-center">
                  <div className="font-mono-tech text-xl sm:text-2xl font-bold text-primary">
                    {item.value}
                  </div>
                  <div className="text-xs text-foreground/50 mt-1 leading-snug">{item.label}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3">
              <a
                href={LINKEDIN_PESSOAL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-border text-sm font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
              >
                <Linkedin className="w-4 h-4" />
                LinkedIn de Douglas
              </a>
              <a
                href={LINKEDIN_EMPRESA}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-border text-sm font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
              >
                <Linkedin className="w-4 h-4" />
                LinkedIn da TEC.IN
              </a>
              <a
                href="https://wa.me/551931991671"
                target="_blank"
                rel="noopener noreferrer"
                className="liquid-fill relative inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Falar com o Especialista
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}