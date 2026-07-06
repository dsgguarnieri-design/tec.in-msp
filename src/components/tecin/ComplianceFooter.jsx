import React from "react";
import { ShieldCheck, FileCheck, Lock, Globe, Mail, Phone, MapPin, ArrowRight } from "lucide-react";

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
    <section id="conformidade" className="relative py-28 overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0">
        <img src={SHIELD_IMG} alt="Security Shield" className="w-full h-full object-cover opacity-15" />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/95 to-background" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        {/* Compliance badges */}
        <div className="text-center mb-20">
          <div className="font-mono-tech text-xs text-signal tracking-widest mb-4">
            // CONFORMIDADE & CONTINUIDADE
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight mb-4">
            Padrões que protegem <span className="text-signal">sua operação</span>.
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Infraestrutura backend em conformidade com os frameworks mais rigorosos do mundo.
          </p>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-12 max-w-4xl mx-auto">
            {COMPLIANCE.map((item) => (
              <div
                key={item.label}
                className="glass-gauge rounded-xl p-6 text-center hover:border-signal/30 transition-colors"
              >
                <item.icon className="w-8 h-8 text-signal mx-auto mb-3" />
                <div className="font-heading text-xl font-bold">{item.label}</div>
                <div className="text-xs text-muted-foreground mt-1">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Command Center: Contact + Infrastructure */}
        <div id="contato" className="grid lg:grid-cols-2 gap-8">
          {/* Contact Terminal */}
          <div className="glass-gauge rounded-2xl p-8">
            <div className="font-mono-tech text-xs text-signal tracking-widest mb-2">
              // TERMINAL DE CONTATO
            </div>
            <h3 className="text-2xl font-heading font-bold mb-2">
              Inicie sua auditoria de conectividade.
            </h3>
            <p className="text-sm text-muted-foreground mb-6">
              Nossa equipe técnica avalia sua infraestrutura e desenha uma política
              de backup sob medida — sem custo, sem compromisso.
            </p>

            <div className="space-y-3 mb-6">
              <a href="mailto:contato@tecinmsp.com.br" className="flex items-center gap-3 text-sm hover:text-signal transition-colors">
                <Mail className="w-4 h-4 text-signal" />
                <span className="font-mono-tech">contato@tecinmsp.com.br</span>
              </a>
              <a href="tel:+551130000000" className="flex items-center gap-3 text-sm hover:text-signal transition-colors">
                <Phone className="w-4 h-4 text-signal" />
                <span className="font-mono-tech">+55 11 3000-0000</span>
              </a>
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                <MapPin className="w-4 h-4 text-signal" />
                <span className="font-mono-tech">São Paulo, Brasil</span>
              </div>
            </div>

            <a
              href="mailto:contato@tecinmsp.com.br"
              className="liquid-fill relative w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-signal text-white font-semibold hover:bg-signal-glow transition-colors"
            >
              Solicitar Auditoria
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          {/* Infrastructure Map */}
          <div className="glass-gauge rounded-2xl p-8">
            <div className="font-mono-tech text-xs text-signal tracking-widest mb-2">
              // INFRAESTRUTURA GLOBAL
            </div>
            <h3 className="text-2xl font-heading font-bold mb-6">
              Data centers redundantes.
            </h3>

            <div className="space-y-3">
              {INFRA_LOCATIONS.map((loc) => (
                <div
                  key={loc.region}
                  className="flex items-center justify-between rounded-lg border border-border bg-obsidian-light/30 p-4"
                >
                  <div className="flex items-center gap-3">
                    <Globe className="w-5 h-5 text-signal" />
                    <div>
                      <div className="text-sm font-semibold">{loc.region}</div>
                      <div className="font-mono-tech text-xs text-muted-foreground">{loc.detail}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyber-mint opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-cyber-mint" />
                    </span>
                    <span className="font-mono-tech text-xs text-cyber-mint uppercase">Online</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-6 border-t border-border">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Latência média global</span>
                <span className="font-mono-tech text-cyber-mint">12 ms</span>
              </div>
              <div className="flex items-center justify-between text-xs mt-2">
                <span className="text-muted-foreground">SLA garantido</span>
                <span className="font-mono-tech text-signal">99.9%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer bar */}
        <footer className="mt-20 pt-8 border-t border-border">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src="https://media.base44.com/images/public/user_6a4037719c7be5ae2a65663e/270318037_logo2.jpg"
                alt="TEC.IN MSP"
                className="h-8 w-auto"
              />
              <div className="font-mono-tech text-xs text-muted-foreground">
                © 2026 TEC.IN MSP · Todos os direitos reservados
              </div>
            </div>
            <div className="flex items-center gap-6">
              <a href="#plataforma" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Plataforma</a>
              <a href="#recuperacao" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Recuperação</a>
              <a href="#conformidade" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Conformidade</a>
              <a href="#contato" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Contato</a>
            </div>
          </div>
          <div className="mt-6 text-center font-mono-tech text-xs text-muted-foreground/60">
            Powered by MSP360 · Arquitetura de resiliência invisível
          </div>
        </footer>
      </div>
    </section>
  );
}