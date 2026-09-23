import React, { useState } from "react";
import {
  ShieldOff,
  RotateCcw,
  KeyRound,
  Cloud,
  Server,
  Database,
  Layers,
  Eye,
  Monitor,
  Terminal,
  Boxes,
  Mail,
  Laptop,
  Globe,
} from "lucide-react";

const TITANIUM_IMG = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/bb496c659_generated_ad0d781b.png";

const PLATFORMS = [
  { icon: Monitor, name: "Windows Server", desc: "Servidores e estações com backup de imagem e arquivo", color: "text-blue-600" },
  { icon: Terminal, name: "Linux", desc: "Distribuições Linux com backup em nível de arquivo", color: "text-yellow-600" },
  { icon: Laptop, name: "macOS", desc: "Macs corporativos com backup de arquivo e sistema", color: "text-gray-600" },
  { icon: Boxes, name: "Hyper-V", desc: "VMs Hyper-V com backup no nível do hypervisor", color: "text-cyan-600" },
  { icon: Server, name: "VMware", desc: "VMs VMware com recuperação instantânea e Instant Boot", color: "text-indigo-600" },
  { icon: Layers, name: "Proxmox VE", desc: "Servidores Proxmox com backup de VMs e containers", color: "text-orange-600" },
  { icon: Mail, name: "Microsoft 365", desc: "Exchange, SharePoint, OneDrive e Teams em backup cloud-to-cloud", color: "text-orange-600" },
  { icon: Globe, name: "Google Workspace", desc: "Gmail, Drive, Calendar e Contatos em backup cloud-to-cloud", color: "text-red-500" },
  { icon: Database, name: "SQL Server", desc: "Backup de bancos SQL com VSS e recuperação granular", color: "text-red-700" },
  { icon: Database, name: "PostgreSQL", desc: "Backup de bancos PostgreSQL com dump consistente", color: "text-blue-700" },
  { icon: Database, name: "MySQL", desc: "Backup de bancos MySQL com recuperação point-in-time", color: "text-amber-600" },
  { icon: Database, name: "MariaDB", desc: "Backup de bancos MariaDB com integridade transacional", color: "text-amber-700" },
];

const FEATURES = [
  {
    icon: ShieldOff,
    title: "Escudo de Imutabilidade",
    benefit: "Proteção contra Ransomware",
    description:
      "Object Lock e WORM podem impedir alteração ou exclusão durante a retenção quando o destino e a política contratados oferecem e mantêm esses controles.",
    specs: ["Object Lock", "WORM Compliance", "Retenção configurável", "Anti-ransomware nativo"],
  },
  {
    icon: RotateCcw,
    title: "Recuperação Universal",
    benefit: "Restore multiplataforma",
    description:
      "Restaure máquinas virtuais e físicas em qualquer plataforma com Instant Boot Restore e recuperação point-in-time precisa.",
    specs: ["Windows · Linux · macOS", "VMware · Hyper-V · Proxmox", "Instant Restore", "Point-in-Time Recovery"],
  },
  {
    icon: KeyRound,
    title: "Loop de Criptografia",
    benefit: "AES-256 ponta a ponta",
    description:
      "Criptografia de nível militar em trânsito e em repouso. Suas chaves nunca saem do seu controle. Cada arquivo é protegido antes de deixar sua infraestrutura.",
    specs: ["AES-256 em repouso", "SSL/TLS em trânsito", "Chaves gerenciadas pelo cliente", "Compliance ready"],
  },
];

const ADDITIONAL = [
  { icon: Cloud, label: "Microsoft 365 & Google Workspace", desc: "Backup cloud-to-cloud para emails, SharePoint, Teams e Drive" },
  { icon: Server, label: "Multi-Cloud Storage", desc: "Amazon S3, Wasabi, Backblaze B2, Azure e Google Cloud" },
  { icon: Database, label: "Backup de Banco de Dados", desc: "SQL Server, Exchange e aplicações com VSS" },
  { icon: Layers, label: "Backup Híbrido & Local", desc: "Armazenamento local + nuvem em uma única política" },
  { icon: Eye, label: "Monitoramento 24/7", desc: "Alertas proativos e relatórios automatizados" },
  { icon: RotateCcw, label: "Backup Incremental Forever", desc: "Backups incrementais com síntese de full automática" },
];

export default function FeatureMatrix() {
  const [activeCard, setActiveCard] = useState(0);

  return (
    <section id="plataforma" className="relative py-16 overflow-hidden bg-secondary/30">
      <div className="absolute inset-0 grid-bg-light opacity-50" />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        {/* Platforms highlight */}
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // PLATAFORMAS PROTEGIDAS
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight leading-tight text-foreground">
            Backup para todas as
            <span className="text-primary"> suas plataformas</span>.
          </h2>
          <p className="mt-4 text-lg text-foreground/60">
            Cobertura completa para sua infraestrutura — independentemente do ambiente.
          </p>
        </div>

        {/* Platform cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-16">
          {PLATFORMS.map((platform) => (
            <div
              key={platform.name}
              className="group bg-card rounded-xl border border-border p-6 text-center hover:border-primary/30 hover:shadow-lg transition-all duration-300"
            >
              <div className="w-14 h-14 mx-auto rounded-xl bg-secondary flex items-center justify-center mb-4 group-hover:bg-primary/10 transition-colors">
                <platform.icon className={`w-7 h-7 ${platform.color}`} />
              </div>
              <div className="text-sm font-bold text-foreground mb-2">{platform.name}</div>
              <div className="text-xs text-foreground/50 leading-relaxed">{platform.desc}</div>
            </div>
          ))}
        </div>

        {/* Section header for features */}
        <div id="seguranca" className="max-w-2xl mb-10 scroll-mt-24">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // ARQUITETURA DE PROTEÇÃO
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight leading-tight text-foreground">
            Tecnologia de backup que
            <span className="text-primary"> nunca dorme</span>.
          </h2>
          <p className="mt-4 text-lg text-foreground/60">
            Cada recurso foi projetado para transformar complexidade técnica em
            uma estratégia de continuidade adequada ao ambiente.
          </p>
        </div>

        {/* Feature cards */}
        <div className="grid lg:grid-cols-3 gap-5 mb-12">
          {FEATURES.map((feature, idx) => (
            <div
              key={feature.title}
              onMouseEnter={() => setActiveCard(idx)}
              className={`group relative rounded-xl border p-5 transition-all duration-300 cursor-pointer overflow-hidden bg-card ${
                activeCard === idx
                  ? "border-primary/40 shadow-[0_8px_30px_-10px_hsla(7,80%,56%,0.2)]"
                  : "border-border hover:border-primary/30 hover:shadow-md"
              }`}
            >
              <div className="relative z-10">
                <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mb-5">
                  <feature.icon className="w-6 h-6 text-primary" />
                </div>

                <div className="font-mono-tech text-xs text-primary/70 mb-2 tracking-wider">
                  {feature.benefit}
                </div>
                <h3 className="text-2xl font-heading font-bold mb-3 text-foreground">{feature.title}</h3>
                <p className="text-sm text-foreground/60 leading-relaxed mb-6">
                  {feature.description}
                </p>

                {/* Specs */}
                <div className="space-y-2 pt-4 border-t border-border">
                  {feature.specs.map((spec) => (
                    <div key={spec} className="flex items-center gap-2">
                      <span className="w-1 h-1 rounded-full bg-primary" />
                      <span className="font-mono-tech text-xs text-foreground/50">{spec}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Additional capabilities grid */}
        <div className="bg-card rounded-xl border border-border p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-1 h-6 bg-primary rounded-full" />
            <h3 className="text-lg font-heading font-semibold text-foreground">
              Capacidades adicionais da plataforma
            </h3>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ADDITIONAL.map((item) => (
              <div
                key={item.label}
                className="group rounded-lg border border-border bg-secondary/30 p-4 hover:border-primary/30 transition-colors"
              >
                <item.icon className="w-5 h-5 text-primary mb-3" />
                <div className="text-sm font-semibold text-foreground mb-1">{item.label}</div>
                <div className="text-xs text-foreground/50 leading-relaxed">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}