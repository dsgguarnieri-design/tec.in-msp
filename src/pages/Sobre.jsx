import React from "react";
import usePageMeta from "@/hooks/usePageMeta";
import { Shield, Users, Target, Award, ArrowRight, Linkedin, BadgeCheck } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

const VALUES = [
  {
    icon: Shield,
    title: "TI Gerenciada",
    desc: "Selecionamos e implementamos as melhores soluções de mercado para a sua infraestrutura.",
  },
  {
    icon: Target,
    title: "Foco no Negócio",
    desc: "Você cuida do seu negócio. Nós cuidamos da tecnologia que mantém ele rodando.",
  },
  {
    icon: Users,
    title: "Atendimento Direto",
    desc: "Você fala com especialistas que conhecem o seu ambiente — sem call center, com monitoramento proativo 24/7.",
  },
  {
    icon: Award,
    title: "Governança Aplicada",
    desc: "Controles e serviços desenhados conforme o contexto do cliente, com referência à LGPD e aos padrões dos provedores contratados.",
  },
];

const HIGHLIGHTS = [
  { value: "17+ anos", label: "de experiência da liderança técnica" },
  { value: "12", label: "plataformas suportadas" },
  { value: "24/7", label: "monitoramento pela Sentix AI" },
];

const CERTIFICATIONS = [
  "Microsoft Certified: Azure Administrator Associate (AZ-104)",
  "Microsoft Certified: Azure Fundamentals (AZ-900)",
];

export default function Sobre() {
  usePageMeta({
    title: "Sobre a TEC.IN MSP | Consultoria de TI, Cloud Microsoft e Backup",
    description: "Conheça a TEC.IN MSP: consultoria de gestão de TI para pequenas e médias empresas, com especialistas certificados Microsoft, backup gerenciado e monitoramento 24/7 pela Sentix AI.",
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
            Cuidamos da TI da sua empresa
            <span className="text-primary text-glow-orange"> para você focar no negócio</span>.
          </h1>
        </div>
      </section>

      {/* About content */}
      <section className="relative py-12 overflow-hidden bg-background">
        <div className="max-w-3xl mx-auto px-6">
          <div className="prose prose-lg max-w-none">
            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              A <strong className="text-foreground">TEC.IN MSP</strong> é uma consultoria de
              <strong className="text-foreground"> gestão de TI</strong> que atende empresas com o
              padrão de um especialista sênior. Mais do que um fornecedor de software, somos parceiros
              da sua operação: cuidamos da infraestrutura, da segurança e da continuidade dos seus
              sistemas no dia a dia.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              Trabalhamos com as melhores soluções de mercado para proteger e gerenciar
              infraestruturas corporativas em <strong className="text-foreground">12 plataformas</strong> —
              incluindo Windows Server, Linux, macOS, VMware, Hyper-V, Proxmox VE, Microsoft 365,
              Google Workspace e bancos de dados como SQL Server, PostgreSQL, MySQL e MariaDB.
              Selecionamos, implementamos e monitoramos a tecnologia certa para cada cliente.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              Atendemos <strong className="text-foreground">pequenas e médias empresas</strong> de
              todo o Brasil que precisam de uma TI confiável, mas não querem manter uma equipe
              interna. Escritórios de advocacia, contabilidades, clínicas, indústrias e varejistas
              contam com a TEC.IN para resolver problemas reais: proteção de dados, recuperação de
              desastre, suporte técnico e monitoramento 24/7.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              Nossa operação combina uma <strong className="text-foreground">liderança técnica
              certificada Microsoft</strong>, parceiros especializados em Microsoft 365 e Azure e a
              <strong className="text-foreground"> Sentix AI</strong>, plataforma própria que monitora,
              automatiza e documenta a infraestrutura dos clientes 24 horas por dia.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              Estruturamos controles para apoiar as obrigações aplicáveis da LGPD e selecionamos provedores com padrões reconhecidos dentro de seus respectivos escopos. SLAs, RTOs e certificações são definidos conforme cada solução contratada. O compromisso é simples: sua TI funcionando, segura e sem dor de cabeça.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 mt-4">
            {HIGHLIGHTS.map((item) => (
              <div key={item.label} className="rounded-xl border border-border bg-secondary/30 p-4 text-center">
                <div className="font-mono-tech text-xl sm:text-2xl font-bold text-primary">{item.value}</div>
                <div className="text-xs text-foreground/50 mt-1 leading-snug">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Liderança */}
      <section id="lideranca" className="relative py-12 overflow-hidden bg-white">
        <div className="max-w-3xl mx-auto px-6">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-3">
            // LIDERANÇA
          </div>
          <div className="rounded-2xl border border-border p-6 sm:p-8 shadow-sm">
            <h2 className="text-2xl font-heading font-bold text-foreground">Douglas de Souza Guarnieri</h2>
            <div className="text-sm text-primary font-semibold mt-1">Fundador e responsável técnico</div>
            <p className="text-base text-foreground/60 leading-relaxed mt-4">
              Mais de 17 anos em infraestrutura Microsoft, com atuação em redes, servidores,
              Microsoft 365, backup corporativo e continuidade de negócio. Coordena os projetos da
              TEC.IN e a evolução da Sentix AI.
            </p>
            <ul className="mt-5 space-y-2">
              {CERTIFICATIONS.map((cert) => (
                <li key={cert} className="flex items-center gap-2 text-sm text-foreground/70">
                  <BadgeCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                  {cert}
                </li>
              ))}
            </ul>
            <a
              href="https://www.linkedin.com/in/douglas-guarnieri/"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-md border border-border text-sm font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
            >
              <Linkedin className="w-4 h-4" aria-hidden="true" />
              Perfil no LinkedIn
            </a>
          </div>
        </div>
      </section>


      {/* Values */}
      <section className="relative py-12 overflow-hidden bg-secondary/30">
        <div className="absolute inset-0 grid-bg-light opacity-40" />

        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <div className="text-center mb-8">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-3">
              // NOSSOS PRINCÍPIOS
            </div>
            <h2 className="text-3xl sm:text-4xl font-heading font-bold text-foreground">
              O que nos move.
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