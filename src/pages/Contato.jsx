import React from "react";
import usePageMeta from "@/hooks/usePageMeta";
import { Mail, MessageCircle, MapPin, Instagram, Linkedin, Clock, ArrowRight } from "lucide-react";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

const CONTACT_METHODS = [
  {
    icon: MessageCircle,
    label: "WhatsApp",
    value: "+55 19 3199-1671",
    href: "https://wa.me/551931991671",
    desc: "Resposta mais rápida — chat direto com nossa equipe",
  },
  {
    icon: Mail,
    label: "E-mail",
    value: "contato@tecinmsp.com.br",
    href: "mailto:contato@tecinmsp.com.br",
    desc: "Para propostas, dúvidas comerciais e suporte",
  },
  {
    icon: Instagram,
    label: "Instagram",
    value: "@tecinmsp",
    href: "https://instagram.com/tecinmsp",
    desc: "Acompanhe dicas e novidades sobre segurança de dados",
  },
  {
    icon: Linkedin,
    label: "LinkedIn",
    value: "TEC.IN MSP",
    href: "https://www.linkedin.com/company/tecinmsp",
    desc: "Acompanhe novidades, conteúdos e cases",
  },
  {
    icon: MapPin,
    label: "Localização",
    value: "Indaiatuba, São Paulo, Brasil",
    href: null,
    desc: "Atendimento em todo o território nacional",
  },
];

export default function Contato() {
  usePageMeta({
    title: "Contato | TEC.IN MSP – Indaiatuba, São Paulo",
    description: "Fale com a TEC.IN MSP: WhatsApp, e-mail, Instagram e LinkedIn. Diagnóstico gratuito de TI para empresas em Indaiatuba, região de Campinas e todo o Brasil.",
  });
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-56 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-white via-white to-secondary/40" />
        <div className="absolute inset-0 grid-bg-light opacity-50" />

        <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary border border-border mb-6">
            <span className="font-mono-tech text-xs text-foreground/70 tracking-widest">
              // FALE CONOSCO
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-heading font-extrabold tracking-tight leading-[1.05] text-foreground">
            Vamos conversar sobre
            <span className="text-primary text-glow-orange"> a TI da sua empresa</span>.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-foreground/60 max-w-2xl mx-auto leading-relaxed">
            Escolha o canal de sua preferência. Respondemos em até 1 dia útil.
          </p>
        </div>
      </section>

      {/* Contact methods */}
      <section className="relative py-12 overflow-hidden bg-white">
        <div className="max-w-5xl mx-auto px-6">
          <div className="grid sm:grid-cols-2 gap-5">
            {CONTACT_METHODS.map((method) => {
              const content = (
                <div className="bg-white rounded-xl border border-border p-6 hover:border-primary/30 hover:shadow-md transition-all h-full flex flex-col">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mb-4">
                    <method.icon className="w-6 h-6 text-primary" />
                  </div>
                  <div className="font-mono-tech text-xs text-primary/70 mb-1 tracking-wider">
                    {method.label}
                  </div>
                  <div className="text-lg font-heading font-bold text-foreground mb-2">
                    {method.value}
                  </div>
                  <p className="text-sm text-foreground/60 leading-relaxed flex-1">
                    {method.desc}
                  </p>
                  {method.href && (
                    <div className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                      Abrir canal
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  )}
                </div>
              );

              return method.href ? (
                <a
                  key={method.label}
                  href={method.href}
                  target={method.href.startsWith("http") ? "_blank" : undefined}
                  rel="noopener noreferrer"
                  className="block"
                >
                  {content}
                </a>
              ) : (
                <div key={method.label} className="block">{content}</div>
              );
            })}
          </div>

          {/* CTA banner */}
          <div className="mt-8 p-8 rounded-xl bg-secondary/50 border border-border text-center">
            <Clock className="w-10 h-10 text-primary mx-auto mb-4" />
            <h3 className="text-xl font-heading font-bold mb-2 text-foreground">
              Prefere que a gente entre em contato?
            </h3>
            <p className="text-sm text-foreground/60 mb-6 max-w-md mx-auto">
              Solicite um diagnóstico gratuito. Avaliamos sua infraestrutura, licenças e backups
              e indicamos o que priorizar — sem custo, sem compromisso.
            </p>
            <a
              href="https://wa.me/551931991671"
              target="_blank"
              rel="noopener noreferrer"
              className="liquid-fill relative inline-flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
            >
              Solicitar Diagnóstico Gratuito
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      <FloatingWhatsApp />
      <ComplianceFooter />
    </div>
  );
}