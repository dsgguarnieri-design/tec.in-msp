import React, { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Server,
  ShieldCheck,
  Cloud,
  Cpu,
  Mail,
  Globe,
  Sparkles,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

const SERVICES = [
  {
    id: "cloud",
    icon: Cloud,
    title: "Cloud Computing",
    desc: "Migração e gestão de nuvem completa: Microsoft Azure, Microsoft 365 e nuvens privadas em um único serviço gerenciado.",
    features: [
      "Migração para Microsoft Azure",
      "Microsoft 365 gerenciado",
      "Nuvens privadas com Proxmox VE",
      "Ambientes híbridos e gestão de custos",
    ],
  },
  {
    icon: Sparkles,
    title: "Sentix AI",
    desc: "Plataforma própria de gestão de TI: ativos, monitoramento, chamados, patches, patrimônio e cofre com controle por empresa e perfil.",
    features: [
      "Inventário e monitoramento contínuos",
      "Chamados e automação de patches",
      "Agenda, patrimônio e cofre",
      "Acesso controlado por perfil",
    ],
    link: { to: "/sentix-ia", label: "Conhecer a plataforma" },
  },
  {
    icon: ShieldCheck,
    title: "Backup Gerenciável",
    desc: "Proteção imutável de dados com criptografia AES-256, recuperação universal e suporte a mais de 12 plataformas.",
    features: [
      "Backup híbrido (local + nuvem)",
      "Proteção anti-ransomware",
      "Recuperação instantânea",
      "Monitoramento 24/7",
    ],
  },
];

const ADDITIONAL = [
  { icon: Mail, label: "Microsoft 365", desc: "Exchange, Teams, SharePoint e OneDrive gerenciados" },
  { icon: Server, label: "Nuvens Privadas", desc: "Proxmox VE com alta disponibilidade" },
  { icon: Globe, label: "Multi-Cloud", desc: "Gestão de custos e recursos em múltiplas nuvens" },
  { icon: Cpu, label: "Ambientes Híbridos", desc: "Integração entre nuvem pública e privada" },
];

export default function Servicos() {
  const location = useLocation();

  useEffect(() => {
    if (location.hash === "#cloud") {
      document.getElementById("cloud")?.scrollIntoView({ behavior: "smooth" });
    }
  }, [location.hash]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-40 pb-20 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-white via-white to-secondary/40" />
        <div className="absolute inset-0 grid-bg-light opacity-60" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary border border-border mb-8">
            <span className="font-mono-tech text-xs text-foreground/70 tracking-widest">
              // SOLUÇÕES ESSENCIAIS
            </span>
          </div>
          <h1 className="text-5xl sm:text-6xl font-heading font-extrabold tracking-tight leading-[1.05] text-foreground">
            TECNOLOGIA QUE
            <br />
            <span className="text-primary text-glow-orange">IMPULSIONA SEU NEGÓCIO</span>
          </h1>
          <p className="mt-6 text-lg text-foreground/60 max-w-2xl mx-auto leading-relaxed">
            Cloud Computing, Sentix AI e Backup Gerenciável: a TEC.IN MSP entrega as três
            soluções essenciais para manter sua operação na nuvem, organizada e protegida.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="#contato"
              className="liquid-fill relative inline-flex items-center gap-2 px-7 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
            >
              Solicitar Diagnóstico
              <ArrowRight className="w-4 h-4" />
            </a>
            <Link
              to="/sentix-ia"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-md border border-border text-foreground font-semibold hover:border-primary hover:text-primary transition-colors"
            >
              Conhecer o Sentix AI
            </Link>
          </div>
        </div>
      </section>

      {/* Services grid */}
      <section className="relative py-20 overflow-hidden bg-secondary/30">
        <div className="absolute inset-0 grid-bg-light opacity-40" />

        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
              // NOSSAS SOLUÇÕES
            </div>
            <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
              As três soluções <span className="text-primary">essenciais</span>.
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SERVICES.map((service) => (
              <div
                key={service.title}
                id={service.id}
                className={`group bg-white rounded-xl border border-border p-7 hover:border-primary/30 hover:shadow-lg transition-all duration-300 ${
                  service.id ? "scroll-mt-32" : ""
                }`}
              >
                <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mb-5 group-hover:bg-primary group-hover:border-primary transition-colors">
                  <service.icon className="w-6 h-6 text-primary group-hover:text-white transition-colors" />
                </div>
                <h3 className="text-xl font-heading font-bold mb-3 text-foreground">{service.title}</h3>
                <p className="text-sm text-foreground/60 leading-relaxed mb-5">{service.desc}</p>
                <div className="space-y-2 pt-4 border-t border-border">
                  {service.features.map((feature) => (
                    <div key={feature} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="text-xs text-foreground/60">{feature}</span>
                    </div>
                  ))}
                </div>
                {service.link && (
                  <Link
                    to={service.link.to}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline mt-4"
                  >
                    {service.link.label} <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            ))}
          </div>

          {/* Cloud capabilities */}
          <div className="bg-white rounded-xl border border-border p-8 shadow-sm mt-12">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-1 h-6 bg-primary rounded-full" />
              <h3 className="text-lg font-heading font-semibold text-foreground">
                Capacidades da nuvem
              </h3>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {ADDITIONAL.map((item) => (
                <div
                  key={item.label}
                  className="group rounded-lg border border-border bg-secondary/30 p-5 hover:border-primary/30 transition-colors text-center"
                >
                  <item.icon className="w-6 h-6 text-primary mx-auto mb-3" />
                  <div className="text-sm font-semibold text-foreground mb-1">{item.label}</div>
                  <div className="text-xs text-foreground/50">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative py-20 overflow-hidden bg-foreground text-white">
        <div
          className="absolute inset-0 opacity-5"
          style={{
            backgroundImage: `linear-gradient(hsla(0,0%,100%,0.08) 1px, transparent 1px), linear-gradient(90deg, hsla(0,0%,100%,0.08) 1px, transparent 1px)`,
            backgroundSize: "32px 32px",
          }}
        />
        <div className="relative z-10 max-w-4xl mx-auto px-6 text-center">
          <h2 className="text-3xl sm:text-4xl font-heading font-bold mb-4">
            Precisa de uma solução sob medida?
          </h2>
          <p className="text-white/60 mb-8 max-w-xl mx-auto">
            Nossa equipe avalia sua infraestrutura e desenha sua estratégia de cloud e
            backup para suas necessidades — sem custo, sem compromisso.
          </p>
          <a
            href="https://wa.me/551931991671"
            target="_blank"
            rel="noopener noreferrer"
            className="liquid-fill relative inline-flex items-center gap-2 px-7 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
          >
            Falar com um Especialista
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>

      <FloatingWhatsApp />
      <ComplianceFooter />
    </div>
  );
}