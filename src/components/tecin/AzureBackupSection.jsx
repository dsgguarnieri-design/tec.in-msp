import React from "react";
import { Link } from "react-router-dom";
import { Cloud, HardDrive, RefreshCcw, Archive, ArrowRight } from "lucide-react";

const AZURE_FEATURES = [
  {
    icon: HardDrive,
    title: "Azure Backup",
    desc: "Proteção nativa de máquinas virtuais, arquivos e bancos de dados no Azure.",
  },
  {
    icon: RefreshCcw,
    title: "Azure Site Recovery",
    desc: "Recuperação de desastres completa, com failover entre regiões.",
  },
  {
    icon: Archive,
    title: "Retenção de Longo Prazo",
    desc: "Arquivamento econômico de backups por anos, sem custo de infraestrutura.",
  },
  {
    icon: Cloud,
    title: "Integração Total",
    desc: "Gestão unificada com monitoramento, alertas e segurança do seu ambiente Azure.",
  },
];

export default function AzureBackupSection() {
  return (
    <section className="relative py-20 overflow-hidden bg-secondary/30">
      <div className="absolute inset-0 grid-bg-light opacity-40" />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="bg-white rounded-xl border border-border p-8 lg:p-12 shadow-sm">
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <div>
              <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
                // AZURE BACKUP
              </div>
              <h2 className="text-3xl sm:text-4xl font-heading font-bold tracking-tight text-foreground">
                O Azure também é parte das minhas <span className="text-primary">soluções de backup</span>.
              </h2>
              <p className="mt-4 text-foreground/60 leading-relaxed">
                Minhas soluções de backup cobrem múltiplas plataformas — e para empresas que
                estão no Azure ou migrando para a nuvem, o Azure Backup e o Azure Site
                Recovery completam sua estratégia de proteção com recuperação de desastres
                entre regiões e retenção de longo prazo.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  to="/cloud"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
                >
                  Conhecer Cloud Computing
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {AZURE_FEATURES.map((feature) => (
                <div
                  key={feature.title}
                  className="rounded-lg border border-border bg-secondary/30 p-5 hover:border-primary/30 transition-colors"
                >
                  <feature.icon className="w-6 h-6 text-primary mb-3" />
                  <div className="text-sm font-semibold text-foreground mb-1">{feature.title}</div>
                  <div className="text-xs text-foreground/50 leading-relaxed">{feature.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}