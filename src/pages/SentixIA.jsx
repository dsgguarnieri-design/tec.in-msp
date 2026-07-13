import React from "react";
import { Link } from "react-router-dom";
import {
  Cpu, Activity, Brain, ShieldCheck, ArrowRight, Bot, HardDrive,
  Network, Zap, Eye, AlertTriangle, CheckCircle2, LineChart, Server,
  Workflow, Lock, Sparkles, Monitor, Clock, Database
} from "lucide-react";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

const SENTIX_LOGO = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/018cc1bde_generated_image.png";
const TECIN_LOGO = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

const POWER_MATRIX = [
  {
    icon: Activity,
    title: "Inventário Dinâmico",
    desc: "Visão completa e em tempo real de cada ativo da sua rede — hardware, software, placas de rede, módulos de RAM e discos. Tudo coletado automaticamente, sem intervenção manual.",
    features: ["Detecção automática de hardware", "Mapeamento de programas instalados", "Histórico de mudanças", "Status online/offline em tempo real"]
  },
  {
    icon: Brain,
    title: "Análise Preditiva",
    desc: "O Sentix IA monitora padrões de uso e alerta antes que problemas aconteçam. Disco prestes a encher? RAM no limite? Você sabe antes de parar de produzir.",
    features: ["Alertas de capacidade de disco", "Monitoramento de memória", "Previsão de falhas de hardware", "Dashboards de tendências"]
  },
  {
    icon: Bot,
    title: "Agente Inteligente",
    desc: "Um agente silencioso instalado em cada máquina coleta dados a cada 6 horas e verifica atualizações a cada 10 minutos. Sem impacto na produtividade, sem janelas irritantes.",
    features: ["Instalação com 1 clique", "Coleta em segundo plano", "Atualização sob demanda", "Desinstalação remota"]
  },
  {
    icon: ShieldCheck,
    title: "Gestão de Manutenções",
    desc: "Registro completo de manutenções preventivas e corretivas por equipamento. Controle de custos, técnicos responsáveis e histórico de intervenções em um só lugar.",
    features: ["Histórico por ativo", "Controle de custo e prazo", "Garantias rastreadas", "Relatórios de intervenção"]
  },
  {
    icon: Workflow,
    title: "Fila de Atendimentos Inteligente",
    desc: "Centralize e priorize chamados com uma fila visual. Cronômetro de atendimento, tempo faturável, SLA e satisfação do cliente — tudo integrado e auditável.",
    features: ["Priorização automática por peso", "Cronômetro de sessão", "Cálculo de tempo faturável", "Avaliação de satisfação"]
  },
  {
    icon: Network,
    title: "Multiplataforma",
    desc: "Acesso completo via web, mobile e app dedicado. Gestores acompanham seus chamados no celular, administradores gerenciam a operação no desktop. Cada perfil vê o que precisa.",
    features: ["Painel web responsivo", "App mobile dedicado", "Controle por perfil (admin/gestor)", "Compartilhamento granular"]
  },
];

const WORKFLOW_STEPS = [
  {
    icon: Database,
    step: "01",
    title: "Coleta",
    desc: "O agente Sentix IA é instalado em cada máquina e coleta dados de hardware, software e rede em segundo plano, sem interferir na rotina do usuário."
  },
  {
    icon: Brain,
    step: "02",
    title: "Análise",
    desc: "A camada de inteligência processa os dados coletados, identifica padrões, detecta anomalias e prevê problemas antes que eles impactem a operação."
  },
  {
    icon: Eye,
    step: "03",
    title: "Visualização",
    desc: "Todos os dados são apresentados em dashboards claros e acionáveis. Você vê o que importa, quando precisa, no desktop ou no celular."
  },
  {
    icon: Zap,
    step: "04",
    title: "Ação",
    desc: "Com a inteligência do Sentix IA, você age antes: atualiza inventário sob demanda, desinstala programas remotamente e previne falhas com dados."
  },
];

export default function SentixIA() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main>
        {/* Hero */}
        <section className="relative pt-40 pb-20 overflow-hidden bg-secondary/20">
          <div className="absolute inset-0 grid-bg-light opacity-40" />
          <div className="absolute top-20 right-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl" />
          <div className="absolute bottom-10 left-10 w-96 h-96 bg-foreground/5 rounded-full blur-3xl" />

          <div className="relative z-10 max-w-7xl mx-auto px-6">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 mb-6">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span className="font-mono-tech text-xs text-primary font-medium tracking-wide">POWERED BY TEC.IN MSP</span>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-heading font-bold tracking-tight mb-6 text-foreground leading-[1.1]">
                  Domine sua TI com o <span className="text-primary">Sentix IA</span>.
                </h1>

                <p className="text-lg text-foreground/60 max-w-xl mb-8 leading-relaxed">
                  A inteligência operacional que a TEC.IN MSP desenvolveu para transformar a gestão dos seus ativos de TI. Inventário automático, análise preditiva e controle total — em uma única plataforma.
                </p>

                <div className="flex flex-col sm:flex-row gap-3">
                  <a
                    href="https://wa.me/551931991671"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="liquid-fill relative inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors"
                  >
                    Solicitar Demonstração
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <Link
                    to="/contato"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-md border border-border text-foreground font-semibold hover:border-primary hover:text-primary transition-colors"
                  >
                    Falar com Especialista
                  </Link>
                </div>

                <div className="flex items-center gap-6 mt-10 pt-8 border-t border-border">
                  <div>
                    <div className="text-2xl font-heading font-bold text-foreground">24/7</div>
                    <div className="text-xs text-foreground/50">Monitoramento</div>
                  </div>
                  <div className="w-px h-10 bg-border" />
                  <div>
                    <div className="text-2xl font-heading font-bold text-foreground">10 min</div>
                    <div className="text-xs text-foreground/50">Sincronização</div>
                  </div>
                  <div className="w-px h-10 bg-border" />
                  <div>
                    <div className="text-2xl font-heading font-bold text-foreground">100%</div>
                    <div className="text-xs text-foreground/50">Automatizado</div>
                  </div>
                </div>
              </div>

              <div className="relative flex justify-center lg:justify-end">
                <div className="relative">
                  <div className="absolute inset-0 bg-primary/10 blur-3xl rounded-full" />
                  <img
                    src={SENTIX_LOGO}
                    alt="Sentix IA - Gestão de TI Inteligente"
                    className="relative w-72 sm:w-96 w-auto drop-shadow-2xl bg-white rounded-2xl p-4"
                  />
                  <div className="absolute -top-4 -right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white shadow-lg border border-border">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-500 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                    </span>
                    <span className="font-mono-tech text-[10px] text-foreground/60 uppercase tracking-wider">Online</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* O Porquê */}
        <section className="py-20 bg-white">
          <div className="max-w-4xl mx-auto px-6 text-center">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
              // POR QUE SENTIX IA
            </div>
            <h2 className="text-3xl sm:text-4xl font-heading font-bold tracking-tight mb-6 text-foreground">
              Não é apenas um software. É a camada de inteligência da sua TI.
            </h2>
            <p className="text-lg text-foreground/60 leading-relaxed">
              O Sentix IA não é mais uma ferramenta de inventário. É uma camada de inteligência que analisa, monitora e previne falhas automaticamente — desenvolvida pela TEC.IN MSP com base em anos de experiência real em campo. Enquanto outras ferramentas apenas listam dados, o Sentix IA os interpreta.
            </p>

            <div className="grid sm:grid-cols-3 gap-4 mt-12">
              <div className="p-5 rounded-xl border border-border bg-secondary/20 text-left">
                <AlertTriangle className="w-6 h-6 text-primary mb-3" />
                <h4 className="font-heading font-semibold text-foreground mb-1 text-sm">Sem Sentix IA</h4>
                <p className="text-xs text-foreground/50">Você descobre o problema quando a máquina já parou. Perde produção, perde dinheiro.</p>
              </div>
              <div className="p-5 rounded-xl border-2 border-primary bg-primary/5 text-left relative">
                <div className="absolute -top-2.5 left-4 px-2 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold uppercase tracking-wider">Sentix IA</div>
                <CheckCircle2 className="w-6 h-6 text-primary mb-3" />
                <h4 className="font-heading font-semibold text-foreground mb-1 text-sm">Com Sentix IA</h4>
                <p className="text-xs text-foreground/60">Você é avisado antes do problema acontecer e age proativamente, sem interrupção.</p>
              </div>
              <div className="p-5 rounded-xl border border-border bg-secondary/20 text-left">
                <LineChart className="w-6 h-6 text-primary mb-3" />
                <h4 className="font-heading font-semibold text-foreground mb-1 text-sm">Resultado</h4>
                <p className="text-xs text-foreground/50">Menos downtime, menos custos com emergências e uma TI que trabalha para você.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Matriz de Poder */}
        <section id="plataforma" className="py-20 bg-secondary/20 relative overflow-hidden">
          <div className="absolute inset-0 grid-bg-light opacity-30" />
          <div className="relative z-10 max-w-7xl mx-auto px-6">
            <div className="text-center mb-14">
              <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
                // MATRIZ DE PODER
              </div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-heading font-bold tracking-tight mb-4 text-foreground">
                Seis pilares de <span className="text-primary">inteligência</span>.
              </h2>
              <p className="text-lg text-foreground/60 max-w-2xl mx-auto">
                Cada funcionalidade do Sentix IA foi projetada para eliminar trabalho manual e antecipar problemas.
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {POWER_MATRIX.map((item) => (
                <div
                  key={item.title}
                  className="group bg-white rounded-2xl border border-border p-6 hover:border-primary/30 hover:shadow-lg transition-all duration-300"
                >
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                    <item.icon className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="font-heading font-bold text-lg text-foreground mb-2">{item.title}</h3>
                  <p className="text-sm text-foreground/60 mb-4 leading-relaxed">{item.desc}</p>
                  <ul className="space-y-1.5">
                    {item.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-foreground/50">
                        <CheckCircle2 className="w-3.5 h-3.5 text-primary/60 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Como Funciona */}
        <section className="py-20 bg-white">
          <div className="max-w-6xl mx-auto px-6">
            <div className="text-center mb-14">
              <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
                // FLUXO DE INTELIGÊNCIA
              </div>
              <h2 className="text-3xl sm:text-4xl font-heading font-bold tracking-tight mb-4 text-foreground">
                Da coleta à ação, em <span className="text-primary">4 passos</span>.
              </h2>
              <p className="text-lg text-foreground/60 max-w-2xl mx-auto">
                Um ciclo contínuo de inteligência que mantém sua infraestrutura saudável sem esforço manual.
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 relative">
              {WORKFLOW_STEPS.map((step, idx) => (
                <div key={step.step} className="relative">
                  {idx < WORKFLOW_STEPS.length - 1 && (
                    <div className="hidden lg:block absolute top-8 left-[60%] w-full h-px bg-gradient-to-r from-primary/40 to-transparent" />
                  )}
                  <div className="relative bg-secondary/20 rounded-2xl border border-border p-6 h-full">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                        <step.icon className="w-6 h-6 text-primary" />
                      </div>
                      <span className="font-mono-tech text-2xl font-bold text-foreground/10">{step.step}</span>
                    </div>
                    <h3 className="font-heading font-bold text-foreground mb-2">{step.title}</h3>
                    <p className="text-sm text-foreground/60 leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Integração / Powered by */}
        <section className="py-20 bg-secondary/20 relative overflow-hidden">
          <div className="absolute inset-0 grid-bg-light opacity-30" />
          <div className="relative z-10 max-w-4xl mx-auto px-6 text-center">
            <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
              // UMA SOLUÇÃO TEC.IN MSP
            </div>
            <h2 className="text-3xl sm:text-4xl font-heading font-bold tracking-tight mb-6 text-foreground">
              A tecnologia exclusiva da TEC.IN MSP.
            </h2>
            <p className="text-lg text-foreground/60 mb-10 leading-relaxed">
              O Sentix IA foi desenvolvido pela equipe de engenharia da TEC.IN MSP para entregar aos clientes uma gestão de TI que vai além do suporte reativo. É a nossa camada de inteligência proprietária, integrada a cada atendimento.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 mb-10">
              <img src={SENTIX_LOGO} alt="Sentix IA" className="h-20 w-auto bg-white rounded-lg p-2" />
              <div className="hidden sm:block">
                <div className="w-16 h-px bg-foreground/20" />
              </div>
              <img src={TECIN_LOGO} alt="TEC.IN MSP" className="h-20 w-auto" />
            </div>

            <div className="grid sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
              <div className="flex flex-col items-center gap-2 p-4 rounded-xl bg-white border border-border">
                <Lock className="w-5 h-5 text-primary" />
                <span className="text-xs font-medium text-foreground/70 text-center">Segurança de dados em primeiro lugar</span>
              </div>
              <div className="flex flex-col items-center gap-2 p-4 rounded-xl bg-white border border-border">
                <Server className="w-5 h-5 text-primary" />
                <span className="text-xs font-medium text-foreground/70 text-center">Infraestrutura em nuvem redundante</span>
              </div>
              <div className="flex flex-col items-center gap-2 p-4 rounded-xl bg-white border border-border">
                <Clock className="w-5 h-5 text-primary" />
                <span className="text-xs font-medium text-foreground/70 text-center">Suporte humano quando precisar</span>
              </div>
            </div>
          </div>
        </section>

        {/* CTA Final */}
        <section className="py-20 bg-white">
          <div className="max-w-4xl mx-auto px-6">
            <div className="relative rounded-3xl bg-foreground p-10 sm:p-14 text-center overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-primary/20 rounded-full blur-3xl" />
              <div className="absolute bottom-0 left-0 w-64 h-64 bg-primary/10 rounded-full blur-3xl" />
              <div className="relative z-10">
                <Monitor className="w-10 h-10 text-primary mx-auto mb-4" />
                <h2 className="text-3xl sm:text-4xl font-heading font-bold text-white mb-4">
                  Pronto para uma TI inteligente?
                </h2>
                <p className="text-white/60 max-w-xl mx-auto mb-8">
                  Agende uma demonstração gratuita e veja o Sentix IA em ação na sua infraestrutura.
                </p>
                <a
                  href="https://wa.me/551931991671"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="liquid-fill relative inline-flex items-center justify-center gap-2 px-8 py-4 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors"
                >
                  Agendar Demonstração Gratuita
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <ComplianceFooter />
      <FloatingWhatsApp />
    </div>
  );
}