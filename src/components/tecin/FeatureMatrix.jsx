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
} from "lucide-react";

const TITANIUM_IMG = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/bb496c659_generated_ad0d781b.png";

const FEATURES = [
  {
    icon: ShieldOff,
    title: "Escudo de Imutabilidade",
    benefit: "Proteção contra Ransomware",
    description:
      "Backups imutáveis com S3 Object Lock garantem que nenhum ataque consiga alterar ou excluir seus dados. Mesmo com acesso comprometido, suas cópias permanecem intactas.",
    specs: ["S3 Object Lock", "WORM Compliance", "Retenção configurável", "Anti-ransomware nativo"],
  },
  {
    icon: RotateCcw,
    title: "Recuperação Universal",
    benefit: "Restore multiplataforma",
    description:
      "Restaure máquinas virtuais e físicas em qualquer plataforma. Suporte completo para Windows, Linux, macOS, VMware, Hyper-V e Proxmox com Instant Boot Restore.",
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
  { icon: Server, label: "Bring-Your-Own-Storage", desc: "Amazon S3, Wasabi, Backblaze B2, Azure e Google Cloud" },
  { icon: Database, label: "Backup de Banco de Dados", desc: "SQL Server, Exchange e aplicações com VSS" },
  { icon: Layers, label: "Backup Híbrido & Local", desc: "Armazenamento local + nuvem em uma única política" },
  { icon: Eye, label: "Monitoramento 24/7", desc: "Alertas proativos e relatórios automatizados" },
  { icon: RotateCcw, label: "Synthetic & Incremental", desc: "Backups incrementais forever com síntese de full" },
];

export default function FeatureMatrix() {
  const [activeCard, setActiveCard] = useState(0);

  return (
    <section id="plataforma" className="relative py-28 overflow-hidden">
      {/* Background accent */}
      <div className="absolute inset-0 grid-bg opacity-20" />
      <div
        className="absolute top-0 right-0 w-1/2 h-full opacity-10 bg-cover bg-center"
        style={{ backgroundImage: `url(${TITANIUM_IMG})` }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        {/* Section header */}
        <div className="max-w-2xl mb-16">
          <div className="font-mono-tech text-xs text-signal tracking-widest mb-4">
            // MOTOR DE POTÊNCIA MSP360
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight leading-tight">
            Tecnologia de backup que
            <span className="text-signal"> nunca dorme</span>.
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Cada recurso foi projetado para transformar complexidade técnica em
            continuidade de negócios absoluta.
          </p>
        </div>

        {/* Feature cards */}
        <div className="grid lg:grid-cols-3 gap-6 mb-20">
          {FEATURES.map((feature, idx) => (
            <div
              key={feature.title}
              onMouseEnter={() => setActiveCard(idx)}
              className={`group relative rounded-xl border p-7 transition-all duration-500 cursor-pointer overflow-hidden ${
                activeCard === idx
                  ? "border-signal/50 bg-obsidian-light/80 shadow-[0_0_40px_-10px_hsla(217,91%,60%,0.3)]"
                  : "border-border bg-obsidian-light/40 hover:border-signal/30"
              }`}
            >
              {/* Glow effect on hover */}
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-signal/10 rounded-full blur-3xl" />
              </div>

              <div className="relative z-10">
                <div className="w-12 h-12 rounded-lg bg-signal/10 border border-signal/20 flex items-center justify-center mb-5">
                  <feature.icon className="w-6 h-6 text-signal" />
                </div>

                <div className="font-mono-tech text-xs text-signal/70 mb-2 tracking-wider">
                  {feature.benefit}
                </div>
                <h3 className="text-2xl font-heading font-bold mb-3">{feature.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                  {feature.description}
                </p>

                {/* Specs reveal on hover */}
                <div className="space-y-2 pt-4 border-t border-border">
                  {feature.specs.map((spec) => (
                    <div key={spec} className="flex items-center gap-2">
                      <span className="w-1 h-1 rounded-full bg-cyber-mint" />
                      <span className="font-mono-tech text-xs text-muted-foreground">{spec}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Additional capabilities grid */}
        <div className="glass-gauge rounded-xl p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-1 h-6 bg-signal rounded-full" />
            <h3 className="text-lg font-heading font-semibold">
              Capacidades adicionais da plataforma
            </h3>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ADDITIONAL.map((item) => (
              <div
                key={item.label}
                className="group rounded-lg border border-border bg-obsidian-light/30 p-4 hover:border-signal/30 transition-colors"
              >
                <item.icon className="w-5 h-5 text-signal mb-3" />
                <div className="text-sm font-semibold mb-1">{item.label}</div>
                <div className="text-xs text-muted-foreground leading-relaxed">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}