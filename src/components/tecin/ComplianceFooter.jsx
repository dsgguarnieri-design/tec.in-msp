import React from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, FileCheck, Lock, Globe, Mail, MessageCircle, MapPin, ArrowRight, Instagram, MonitorDown } from "lucide-react";
import QuoteForm from "@/components/tecin/QuoteForm";

const SHIELD_IMG = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/d8c24d6fc_generated_004e7231.png";

const COMPLIANCE = [
  { icon: FileCheck, label: "LGPD", desc: "Lei Geral de Proteção de Dados" },
  { icon: ShieldCheck, label: "SOC 2", desc: "Service Organization Control" },
  { icon: Lock, label: "HIPAA", desc: "Health Insurance Portability" },
  { icon: FileCheck, label: "ISO 27001", desc: "Gestão de Segurança da Informação" },
];

const INFRA_LOCATIONS = [
  { region: "América do Sul", detail: "São Paulo · BR", status: "operational" },
  { region: "América do Norte", detail: "Virginia · EUA", status: "operational" },
  { region: "Europa", detail: "Frankfurt · DE", status: "operational" },
];

export default function ComplianceFooter() {
  return (
    <section id="conformidade" className="relative py-16 overflow-hidden bg-secondary/30">
      <div className="absolute inset-0 grid-bg-light opacity-40" />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        {/* Compliance badges */}
        <div className="text-center mb-12">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // CONFORMIDADE & CONTINUIDADE
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight mb-4 text-foreground">
            Padrões que protegem <span className="text-primary">sua operação</span>.
          </h2>
          <p className="text-lg text-foreground/60 max-w-2xl mx-auto">
            Infraestrutura em conformidade com os frameworks mais rigorosos do mundo.
          </p>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-8 max-w-4xl mx-auto">
            {COMPLIANCE.map((item) => (
              <div
                key={item.label}
                className="bg-white rounded-xl border border-border p-6 text-center hover:border-primary/30 hover:shadow-md transition-all"
              >
                <item.icon className="w-8 h-8 text-primary mx-auto mb-3" />
                <div className="font-heading text-xl font-bold text-foreground">{item.label}</div>
                <div className="text-xs text-foreground/50 mt-1">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Quote Form */}
        <div className="mb-8">
          <QuoteForm />
        </div>

        {/* Command Center: Contact + Infrastructure */}
        <div id="contato" className="grid lg:grid-cols-2 gap-8">
          {/* Contact Terminal */}
          <div className="bg-white rounded-2xl border border-border p-8 shadow-sm">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-2">
              // TERMINAL DE CONTATO
            </div>
            <h3 className="text-2xl font-heading font-bold mb-2 text-foreground">
              Inicie sua auditoria de conectividade.
            </h3>
            <p className="text-sm text-foreground/60 mb-6">
              Nossa equipe técnica avalia sua infraestrutura e desenha sua estratégia
              de cloud e backup sob medida — sem custo, sem compromisso.
            </p>

            <div className="space-y-3 mb-6">
              <a href="mailto:contato@tecinmsp.com.br" className="flex items-center gap-3 text-sm hover:text-primary transition-colors">
                <Mail className="w-4 h-4 text-primary" />
                <span className="font-mono-tech">contato@tecinmsp.com.br</span>
              </a>
              <a href="https://wa.me/551931991671" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 text-sm hover:text-primary transition-colors">
                <MessageCircle className="w-4 h-4 text-primary" />
                <span className="font-mono-tech">+55 19 3199-1671</span>
              </a>
              <a href="https://instagram.com/tecinmsp" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 text-sm hover:text-primary transition-colors">
                <Instagram className="w-4 h-4 text-primary" />
                <span className="font-mono-tech">@tecinmsp</span>
              </a>
              <div className="flex items-center gap-3 text-sm text-foreground/60">
                <MapPin className="w-4 h-4 text-primary" />
                <span className="font-mono-tech">Indaiatuba, São Paulo, Brasil</span>
              </div>
            </div>

            <a
              href="https://wa.me/551931991671"
              target="_blank"
              rel="noopener noreferrer"
              className="liquid-fill relative w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors"
            >
              Solicitar Auditoria
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          {/* Infrastructure Map */}
          <div className="bg-white rounded-2xl border border-border p-8 shadow-sm">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-2">
              // INFRAESTRUTURA GLOBAL
            </div>
            <h3 className="text-2xl font-heading font-bold mb-6 text-foreground">
              Data centers redundantes.
            </h3>

            <div className="space-y-3">
              {INFRA_LOCATIONS.map((loc) => (
                <div
                  key={loc.region}
                  className="flex items-center justify-between rounded-lg border border-border bg-secondary/30 p-4"
                >
                  <div className="flex items-center gap-3">
                    <Globe className="w-5 h-5 text-primary" />
                    <div>
                      <div className="text-sm font-semibold text-foreground">{loc.region}</div>
                      <div className="font-mono-tech text-xs text-foreground/50">{loc.detail}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                    </span>
                    <span className="font-mono-tech text-xs text-primary uppercase">Online</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-6 border-t border-border">
              <div className="flex items-center justify-between text-xs">
                <span className="text-foreground/50">Latência média global</span>
                <span className="font-mono-tech text-primary">12 ms</span>
              </div>
              <div className="flex items-center justify-between text-xs mt-2">
                <span className="text-foreground/50">SLA garantido</span>
                <span className="font-mono-tech text-primary">99.9%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer bar */}
        <footer className="mt-12 pt-6 border-t border-border">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src="https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png"
                alt="TEC.IN MSP"
                loading="lazy"
                className="h-28 w-auto"
              />
              <div className="font-mono-tech text-xs text-foreground/50">
                © 2026 TEC.IN MSP · Todos os direitos reservados
              </div>
            </div>
            <div className="flex items-center gap-6">
              <Link to="/sentix-ia" className="text-xs text-foreground/50 hover:text-primary transition-colors">Sentix AI</Link>
              <Link to="/servicos" className="text-xs text-foreground/50 hover:text-primary transition-colors">Serviços</Link>
              <a href="#plataforma" className="text-xs text-foreground/50 hover:text-primary transition-colors">Plataforma</a>
              <a href="#recuperacao" className="text-xs text-foreground/50 hover:text-primary transition-colors">Recuperação</a>
              <a href="#conformidade" className="text-xs text-foreground/50 hover:text-primary transition-colors">Conformidade</a>
              <Link to="/sobre" className="text-xs text-foreground/50 hover:text-primary transition-colors">Sobre</Link>
              <Link to="/contato" className="text-xs text-foreground/50 hover:text-primary transition-colors">Contato</Link>
              <Link to="/ti-verde" className="text-xs text-foreground/50 hover:text-primary transition-colors">TI Verde</Link>
              <Link to="/acessibilidade" className="text-xs text-foreground/50 hover:text-primary transition-colors">Acessibilidade</Link>
              <a
                href="https://download.anydesk.com/AnyDesk.exe"
                download
                className="inline-flex items-center gap-1.5 text-xs text-foreground/50 hover:text-primary transition-colors"
              >
                <MonitorDown className="w-3.5 h-3.5" />
                Suporte Remoto
              </a>

            </div>
          </div>
          <div className="mt-6 text-center font-mono-tech text-xs text-foreground/40">
            TEC.IN MSP · Arquitetura de resiliência invisível
          </div>
        </footer>
      </div>
    </section>
  );
}