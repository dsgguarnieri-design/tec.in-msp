import React from "react";
import usePageMeta from "@/hooks/usePageMeta";
import { Shield, Users, Target, Award, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import ConsultantProfile from "@/components/tecin/ConsultantProfile";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

const VALUES = [
  {
    icon: Shield,
    title: "TI Gerenciada",
    desc: "Eu seleciono e implemento as melhores soluções de mercado para sua infraestrutura.",
  },
  {
    icon: Target,
    title: "Foco no Negócio",
    desc: "Você cuida do seu negócio. Eu cuido da tecnologia que mantém ele rodando.",
  },
  {
    icon: Users,
    title: "Atendimento Direto",
    desc: "Você fala sempre com o especialista — sem intermediários, com monitoramento proativo 24/7.",
  },
  {
    icon: Award,
    title: "Governança Aplicada",
    desc: "Controles e serviços desenhados conforme o contexto do cliente, com referência à LGPD e aos padrões dos provedores contratados.",
  },
];

export default function Sobre() {
  usePageMeta({
    title: "Sobre | Douglas Guarnieri, Consultor de TI e Cloud | TEC.IN MSP",
    description: "Conheça Douglas de Souza Guarnieri: consultor de TI com 18 anos de experiência em cloud Microsoft, backup corporativo e gestão inteligente de TI pela TEC.IN MSP.",
  });
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-56 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-background via-background to-secondary/40" />
        <div className="absolute inset-0 grid-bg-light opacity-50" />

        <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary border border-border mb-6">
            <span className="font-mono-tech text-xs text-foreground/70 tracking-widest">
              // SOBRE A TEC.IN MSP
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-heading font-extrabold tracking-tight leading-[1.05] text-foreground">
            Eu cuido da TI da sua empresa
            <span className="text-primary text-glow-orange"> para você focar no negócio</span>.
          </h1>
        </div>
      </section>

      {/* About content */}
      <section className="relative py-12 overflow-hidden bg-background">
        <div className="max-w-3xl mx-auto px-6">
          <div className="prose prose-lg max-w-none">
            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              A <strong className="text-foreground">TEC.IN MSP</strong> é a consultoria de
              <strong className="text-foreground"> gestão de TI</strong> que eu, Douglas de Souza
              Guarnieri, fundei para atender empresas com o padrão de um especialista sênior. Não
              sou apenas um fornecedor de software — sou parceiro da sua operação, cuidando da
              infraestrutura, segurança e continuidade dos seus sistemas no dia a dia.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              Trabalho com as melhores soluções de mercado para proteger e gerenciar
              infraestruturas corporativas em <strong className="text-foreground">12 plataformas</strong> —
              incluindo Windows Server, Linux, macOS, VMware, Hyper-V, Proxmox VE, Microsoft 365,
              Google Workspace e bancos de dados como SQL Server, PostgreSQL, MySQL e MariaDB.
              Eu seleciono, implemento e monitoro a tecnologia certa para cada cliente.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              Atendo <strong className="text-foreground">pequenas e médias empresas</strong> de
              todo o Brasil que precisam de uma TI confiável, mas não querem manter uma equipe
              interna. Escritórios de advocacia, contabilidades, clínicas, indústrias e varejistas
              contam comigo para resolver problemas reais: proteção de dados, recuperação de
              desastre, suporte técnico e monitoramento 24/7.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              Estruturo controles para apoiar as obrigações aplicáveis da LGPD e seleciono provedores com padrões reconhecidos dentro de seus respectivos escopos. SLAs, RTOs e certificações são definidos conforme cada solução contratada. O compromisso é simples: sua TI funcionando, segura e sem dor de cabeça.
            </p>
          </div>
        </div>
      </section>

      <ConsultantProfile />

      {/* Values */}
      <section className="relative py-12 overflow-hidden bg-secondary/30">
        <div className="absolute inset-0 grid-bg-light opacity-40" />

        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <div className="text-center mb-8">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-3">
              // MEUS PRINCÍPIOS
            </div>
            <h2 className="text-3xl sm:text-4xl font-heading font-bold text-foreground">
              O que me move.
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {VALUES.map((value) => (
              <div
                key={value.title}
                className="bg-card rounded-xl border border-border p-6 hover:border-primary/30 hover:shadow-md transition-all"
              >
                <div className="w-12 h-12 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center mb-4">
                  <value.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-lg font-heading font-bold mb-2 text-foreground">
                  {value.title}
                </h3>
                <p className="text-sm text-foreground/60 leading-relaxed">{value.desc}</p>
              </div>
            ))}
          </div>

          <div className="text-center mt-10">
            <Link
              to="/contato"
              className="liquid-fill relative inline-flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
            >
              Solicitar Auditoria
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <FloatingWhatsApp />
      <ComplianceFooter />
    </div>
  );
}