import React from "react";
import { Link } from "react-router-dom";
import {
  Server,
  Database,
  ShieldCheck,
  Network,
  RefreshCcw,
  LineChart,
  Search,
  Rocket,
  Gauge,
  Activity,
  Cloud,
  Boxes,
  Globe,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

const SERVICES = [
  {
    icon: Server,
    title: "Máquinas Virtuais",
    desc: "Infraestrutura escalável sob demanda, com Windows e Linux, pronta para crescer junto com sua operação.",
    features: ["VMs Windows e Linux", "Alta disponibilidade entre zonas", "Snapshots e imagens gerenciadas", "Dimensionamento sob demanda"],
  },
  {
    icon: Database,
    title: "Armazenamento & Dados",
    desc: "Blob Storage, Azure Files e bancos de dados gerenciados com redundância e camadas de acesso otimizadas.",
    features: ["Blob Storage redundante", "Azure Files para compartilhamento", "Azure SQL gerenciado", "Camadas de acesso otimizadas"],
  },
  {
    icon: ShieldCheck,
    title: "Identidade & Segurança",
    desc: "Microsoft Entra ID, MFA e proteção contínua dos seus recursos em nuvem.",
    features: ["Entra ID com SSO", "MFA e acesso condicional", "Microsoft Defender for Cloud", "Políticas e conformidade"],
  },
  {
    icon: Network,
    title: "Redes & Conectividade",
    desc: "Rede virtual isolada e conexão segura entre sua empresa, suas filiais e a nuvem.",
    features: ["VNet e sub-redes isoladas", "VPN Gateway site a site", "ExpressRoute dedicado", "Balanceamento de carga"],
  },
  {
    icon: RefreshCcw,
    title: "Continuidade & DR",
    desc: "Backup e recuperação de desastres nativos do Azure para sua operação nunca parar.",
    features: ["Azure Backup gerenciado", "Azure Site Recovery", "Retenção de longo prazo", "Restauração granular"],
  },
  {
    icon: LineChart,
    title: "Gerenciamento & Custos",
    desc: "Observabilidade completa e otimização financeira do seu ambiente em nuvem.",
    features: ["Azure Monitor e alertas", "Log Analytics centralizado", "Otimização de custos", "Dimensionamento recomendado"],
  },
];

const HYBRID = [
  { icon: Search, label: "Azure Migrate", desc: "Avaliação e migração assistida do seu ambiente" },
  { icon: Boxes, label: "Azure Arc", desc: "Gestão de servidores dentro e fora do Azure" },
  { icon: Globe, label: "Ambientes Híbridos", desc: "Nuvem e infraestrutura local trabalhando juntos" },
  { icon: Cloud, label: "Escala Sob Demanda", desc: "Cresça sem investir em hardware" },
];

const STEPS = [
  { num: "01", icon: Search, title: "Avaliação", desc: "Analisamos seu ambiente atual, aplicações e volumes para desenhar o destino ideal no Azure." },
  { num: "02", icon: Rocket, title: "Migração", desc: "Migramos servidores, dados e aplicações em janelas planejadas, sem interromper sua operação." },
  { num: "03", icon: Gauge, title: "Otimização", desc: "Ajustamos custos, segurança e performance seguindo as práticas recomendadas da Microsoft." },
  { num: "04", icon: Activity, title: "Gestão Contínua", desc: "Monitoramos 24/7, aplicamos atualizações e mantemos seu ambiente sempre saudável." },
];

export default function CloudComputing() {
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
              // MICROSOFT AZURE
            </span>
          </div>
          <h1 className="text-5xl sm:text-6xl font-heading font-extrabold tracking-tight leading-[1.05] text-foreground">
            O PODER DO AZURE
            <br />
            <span className="text-primary text-glow-orange">PARA SUA EMPRESA</span>
          </h1>
          <p className="mt-6 text-lg text-foreground/60 max-w-2xl mx-auto leading-relaxed">
            Migração, gestão e otimização de ambientes Microsoft Azure — infraestrutura
            escalável, segura e gerenciada de ponta a ponta pela TEC.IN MSP.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href="#contato"
              className="liquid-fill relative inline-flex items-center gap-2 px-7 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
            >
              Solicitar Avaliação
              <ArrowRight className="w-4 h-4" />
            </a>
            <Link
              to="/backup"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-md border border-border text-foreground font-semibold hover:border-primary hover:text-primary transition-colors"
            >
              Conhecer Backup Gerenciável
            </Link>
          </div>
        </div>
      </section>

      {/* Azure services grid */}
      <section className="relative py-20 overflow-hidden bg-secondary/30">
        <div className="absolute inset-0 grid-bg-light opacity-40" />

        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
              // SERVIÇOS DO AZURE
            </div>
            <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
              Tudo o que o Azure <span className="text-primary">tem a oferecer</span>.
            </h2>
            <p className="mt-4 text-lg text-foreground/60">
              Da computação à segurança: cada serviço entregue, configurado e gerenciado pela nossa equipe.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SERVICES.map((service) => (
              <div
                key={service.title}
                className="group bg-white rounded-xl border border-border p-7 hover:border-primary/30 hover:shadow-lg transition-all duration-300"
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
              </div>
            ))}
          </div>

          {/* Hybrid capabilities */}
          <div className="bg-white rounded-xl border border-border p-8 shadow-sm mt-12">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-1 h-6 bg-primary rounded-full" />
              <h3 className="text-lg font-heading font-semibold text-foreground">
                Capacidades híbridas
              </h3>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {HYBRID.map((item) => (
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

      {/* Journey */}
      <section className="relative py-20 overflow-hidden">
        <div className="absolute inset-0 grid-bg-light opacity-40" />
        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
              // COMO COMEÇAR
            </div>
            <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
              Do ambiente atual à <span className="text-primary">nuvem gerenciada</span>.
            </h2>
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
            Pronto para migrar para o Azure?
          </h2>
          <p className="text-white/60 mb-8 max-w-xl mx-auto">
            Nossa equipe avalia seu ambiente atual e desenha o plano de migração ideal —
            sem custo, sem compromisso.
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