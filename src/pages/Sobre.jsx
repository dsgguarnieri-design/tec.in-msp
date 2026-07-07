import React from "react";
import { Shield, Users, Target, Award, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";

const VALUES = [
  {
    icon: Shield,
    title: "Segurança Absoluta",
    desc: "Criptografia AES-256 ponta a ponta e backups imutáveis que nenhum ataque consegue comprometer.",
  },
  {
    icon: Target,
    title: "Foco em Continuidade",
    desc: "Recuperação point-in-time com RTO inferior a 1 hora para que sua operação nunca pare.",
  },
  {
    icon: Users,
    title: "Atendimento Humano",
    desc: "Equipe técnica especializada, monitoramento proativo 24/7 e suporte em português.",
  },
  {
    icon: Award,
    title: "Conformidade Real",
    desc: "Infraestrutura alinhada com LGPD, SOC 2, ISO 27001 e HIPAA — não apenas no discurso.",
  },
];

export default function Sobre() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-40 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-white via-white to-secondary/40" />
        <div className="absolute inset-0 grid-bg-light opacity-50" />

        <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary border border-border mb-6">
            <span className="font-mono-tech text-xs text-foreground/70 tracking-widest">
              // SOBRE A TEC.IN MSP
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-heading font-extrabold tracking-tight leading-[1.05] text-foreground">
            Resiliência invisível para
            <span className="text-primary text-glow-orange"> empresas que não param</span>.
          </h1>
        </div>
      </section>

      {/* About content */}
      <section className="relative py-12 overflow-hidden bg-white">
        <div className="max-w-3xl mx-auto px-6">
          <div className="prose prose-lg max-w-none">
            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              A <strong className="text-foreground">TEC.IN MSP</strong> é uma empresa brasileira
              especializada em <strong className="text-foreground">backup em nuvem corporativo</strong>,
              segurança de dados e recuperação de desastre. Nascemos para resolver um problema
              real que afeta milhares de empresas: a falsa sensação de segurança diante de ataques
              ransomware, falhas de hardware e exclusões acidentais que podem parar uma operação
              inteira em minutos.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              Nossa plataforma protege infraestruturas corporativas em <strong className="text-foreground">12 plataformas</strong> —
              incluindo Windows Server, Linux, macOS, VMware, Hyper-V, Proxmox VE, Microsoft 365,
              Google Workspace e bancos de dados como SQL Server, PostgreSQL, MySQL e MariaDB.
              Com backups imutáveis, criptografia AES-256 e recuperação point-in-time, garantimos
              que seus dados estejam sempre disponíveis, íntegros e protegidos contra qualquer ameaça.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              Atendemos <strong className="text-foreground">pequenas e médias empresas</strong> de
              todo o Brasil que dependem da continuidade de seus sistemas para operar — escritórios
              de advocacia, contabilidades, clínicas, indústrias, varejistas e prestadores de serviços
              que não podem se dar ao luxo de perder dados críticos. Para esses negócios, a TEC.IN MSP
              atua como um parceiro estratégico de TI, não apenas como um fornecedor de software.
            </p>

            <p className="text-lg text-foreground/70 leading-relaxed mb-6">
              A empresa é construída por uma equipe de engenheiros de infraestrutura e especialistas
              em cibersegurança com anos de experiência em ambientes corporativos de missão crítica.
              Nosso compromisso é transformar complexidade técnica em continuidade de negócios:
              monitoramos sua infraestrutura 24/7, antecipamos problemas e garantimos que cada
              arquivo seja recuperável quando você mais precisar. Infraestrutura em conformidade com
              LGPD, SOC 2, ISO 27001 e HIPAA, data centers redundantes em São Paulo, Virgínia e
              Frankfurt, e SLA garantido de 99,9%.
            </p>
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
                className="bg-white rounded-xl border border-border p-6 hover:border-primary/30 hover:shadow-md transition-all"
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
              Fale com a gente
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <ComplianceFooter />
    </div>
  );
}