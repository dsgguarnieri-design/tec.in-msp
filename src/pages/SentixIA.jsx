import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Accessibility,
  Activity,
  AlertTriangle,
  Archive,
  ArrowRight,
  BarChart3,
  BellRing,
  Bot,
  BookOpenCheck,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Cpu,
  Eye,
  FileBarChart,
  Gauge,
  HardDrive,
  KeyRound,
  Laptop,
  Leaf,
  LockKeyhole,
  MessageCircle,
  Monitor,
  RefreshCcw,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TicketCheck,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";
import Navbar from "@/components/tecin/Navbar";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

const SENTIX_LOGO = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/018cc1bde_generated_image.png";
const TECIN_LOGO = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";
const WHATSAPP_URL = "https://wa.me/551931991671";

const OUTCOMES = [
  { icon: Eye, title: "Visibilidade contínua", text: "Inventário, status e histórico em uma visão centralizada." },
  { icon: Bot, title: "Atuação proativa", text: "O agente identifica sinais de risco e pode iniciar o atendimento automaticamente." },
  { icon: Clock3, title: "Atendimento rastreável", text: "Chamados, SLA, cronômetro e histórico em um único fluxo." },
  { icon: ShieldCheck, title: "Controle por empresa", text: "Usuários e gestores acessam somente o que lhes pertence." },
];

const BACKUP_STANDARDS = [
  {
    icon: ShieldCheck,
    label: "LGPD",
    subtitle: "Proteção de dados",
    text: "Recursos e práticas que apoiam o tratamento responsável, a segurança e a governança de dados pessoais.",
  },
  {
    icon: Eye,
    label: "SOC 2",
    subtitle: "Controles auditados",
    text: "Provedores selecionados possuem relatórios de controles relacionados à segurança, disponibilidade e confidencialidade.",
  },
  {
    icon: LockKeyhole,
    label: "HIPAA",
    subtitle: "Dados de saúde",
    text: "Plataformas compatíveis podem oferecer recursos adequados a cargas reguladas de saúde, quando aplicável ao serviço.",
  },
  {
    icon: Shield,
    label: "ISO 27001",
    subtitle: "Gestão de segurança",
    text: "Provedores com sistemas de gestão de segurança da informação certificados dentro de seus respectivos escopos.",
  },
];

const PRODUCT_TABS = [
  {
    id: "ativos",
    label: "Ativos",
    icon: Cpu,
    eyebrow: "Inventário automático",
    title: "Cada equipamento com contexto, histórico e responsável.",
    description: "O agente coleta informações técnicas e mantém o inventário organizado para facilitar suporte, planejamento e auditoria.",
    bullets: ["Hardware e softwares instalados", "Máquinas físicas e virtualizadas", "Garantias e manutenções", "Vinculação do ativo ao usuário"],
    stats: [["Ativos", "24"], ["Online", "21"], ["Com agente", "23"]],
    rows: [
      { name: "NOTE-COMERCIAL", detail: "Windows 11 Pro · Notebook", status: "Online", tone: "green" },
      { name: "SRV-ARQUIVOS", detail: "Windows Server · Virtual", status: "Online", tone: "green" },
      { name: "PC-FINANCEIRO", detail: "Windows 10 Pro · Desktop", status: "Offline", tone: "slate" },
    ],
  },
  {
    id: "monitoramento",
    label: "Monitoramento",
    icon: Activity,
    eyebrow: "Visão operacional",
    title: "Identifique sinais de risco e transforme alertas em ação.",
    description: "O SENTIX acompanha condições técnicas, aplica regras configuráveis e pode abrir um chamado automaticamente quando algo exige atenção.",
    bullets: ["CPU, memória, disco e disponibilidade do agente", "Alertas de proteção, backup e falhas remotas", "Chamados automáticos sem duplicidade", "Normalização e resolução automática configurável"],
    stats: [["Regras ativas", "8"], ["Em observação", "2"], ["Alertas", "3"]],
    rows: [
      { name: "Disco acima do limite", detail: "NOTE-FINANCEIRO · condição persistente", status: "Chamado criado", tone: "amber" },
      { name: "CPU em uso crítico", detail: "SRV-APLICACAO · validação em andamento", status: "Observando", tone: "blue" },
      { name: "Agente normalizado", detail: "PC-COMERCIAL · comunicação restabelecida", status: "Resolvido", tone: "green" },
    ],
  },
  {
    id: "patches",
    label: "Patches",
    icon: RefreshCcw,
    eyebrow: "Atualizações gerenciadas",
    title: "Padronize atualizações sem perder o controle da operação.",
    description: "Crie políticas por empresa, defina janelas de manutenção e acompanhe o histórico de cada execução.",
    bullets: ["Políticas por empresa", "Janelas de manutenção", "Implantação piloto", "Histórico e status de execução"],
    stats: [["Políticas", "4"], ["Piloto", "1"], ["Concluídas", "32"]],
    rows: [
      { name: "Estações administrativas", detail: "Seg–Sex · 20:00–05:00", status: "Ativa", tone: "green" },
      { name: "Servidores", detail: "Sábado · 23:00–04:00", status: "Pausada", tone: "amber" },
      { name: "Piloto comercial", detail: "Validação antes da implantação", status: "Concluída", tone: "blue" },
    ],
  },
  {
    id: "chamados",
    label: "Chamados",
    icon: TicketCheck,
    eyebrow: "Central de atendimento",
    title: "Do pedido do usuário ao histórico final do atendimento.",
    description: "Organize prioridades, acompanhe o tempo investido e mantenha cliente e equipe atualizados durante todo o chamado.",
    bullets: ["Fila por prioridade", "Atendimento remoto ou presencial", "SLA e cronômetro", "Notificações segmentadas"],
    stats: [["Abertos", "5"], ["Em atendimento", "2"], ["No prazo", "96%"]],
    rows: [
      { name: "Acesso ao sistema", detail: "Prioridade alta · Remoto", status: "Em atendimento", tone: "blue" },
      { name: "Troca de equipamento", detail: "Prioridade média · Local", status: "Aberto", tone: "amber" },
      { name: "Atualização concluída", detail: "Histórico e avaliação opcional", status: "Resolvido", tone: "green" },
    ],
  },
  {
    id: "agenda",
    label: "Agenda",
    icon: CalendarClock,
    eyebrow: "Planejamento integrado",
    title: "Quadros, cartões e compromissos em um único calendário.",
    description: "Organize a rotina administrativa em quadros visuais e reúna compromissos do SENTIX, Microsoft Outlook e Google Agenda na mesma visão.",
    bullets: ["Quadros, colunas, cartões e anexos", "Calendário unificado com identificação por origem", "Sincronização com múltiplas contas Outlook e Google", "Recorrências, lembretes e avisos de feriados"],
    stats: [["Quadros", "4"], ["Agendas", "3"], ["Próximas 24h", "6"]],
    rows: [
      { name: "Reunião de alinhamento", detail: "Outlook · Hoje, 14:00", status: "Sincronizado", tone: "blue" },
      { name: "Visita técnica", detail: "SENTIX · Cliente Delta", status: "Planejado", tone: "amber" },
      { name: "Renovação de contrato", detail: "Google Agenda · Recorrência anual", status: "Confirmado", tone: "green" },
    ],
  },
  {
    id: "cofre",
    label: "Cofre",
    icon: KeyRound,
    eyebrow: "Acesso controlado",
    title: "Credenciais organizadas por empresa e por usuário.",
    description: "Centralize acessos operacionais com separação de dados, controle por perfil e registro de visualizações.",
    bullets: ["Cofre individual por usuário", "Organização por empresa", "Histórico de visualizações", "Recuperação administrativa controlada"],
    stats: [["Empresas", "8"], ["Usuários", "36"], ["Acessos", "Controlados"]],
    rows: [
      { name: "Portal corporativo", detail: "Financeiro · acesso individual", status: "Protegido", tone: "green" },
      { name: "Servidor de arquivos", detail: "TI · acesso administrativo", status: "Protegido", tone: "green" },
      { name: "Conta de serviço", detail: "Infraestrutura · acesso auditado", status: "Auditado", tone: "blue" },
    ],
  },
];

const MODULES = [
  { icon: Cpu, title: "Gestão de ativos", text: "Inventário automático de hardware, software, rede, garantias, manutenções e responsáveis." },
  { icon: Activity, title: "Monitoramento proativo", text: "Telemetria, regras configuráveis e indicadores que ajudam a agir antes que o problema cause uma parada." },
  { icon: RefreshCcw, title: "Automação de patches", text: "Políticas por empresa, janelas de manutenção, pilotos e histórico de implantação." },
  { icon: TicketCheck, title: "Chamados e SLA", text: "Fila priorizada, atendimento remoto ou local, cronômetro, anexos e notificações." },
  { icon: CalendarClock, title: "Agenda e calendário", text: "Quadros, cartões, anexos, recorrências e compromissos do SENTIX, Outlook e Google em uma visão unificada." },
  { icon: Wrench, title: "Operações remotas", text: "Diagnósticos e ações administrativas controladas, com contexto do equipamento." },
  { icon: KeyRound, title: "Cofre de acessos", text: "Credenciais organizadas por usuário e empresa, com controle e rastreabilidade." },
  { icon: FileBarChart, title: "Relatórios gerenciais", text: "Exportações e visões consolidadas para apoiar planejamento e tomada de decisão." },
  { icon: BellRing, title: "Alertas e chamados automáticos", text: "Eventos relevantes podem notificar a equipe administrativa e abrir atendimentos sem gerar duplicidade." },
  { icon: Archive, title: "Gestão de patrimônio", text: "Bens, responsáveis, valores, documentos, garantias, manutenções e histórico do ciclo de vida." },
  { icon: Leaf, title: "TI Verde", text: "Indicadores por empresa e ativo para apoiar manutenção, reaproveitamento, doação e descarte responsável." },
  { icon: HardDrive, title: "Backup e continuidade", text: "Acompanhamento de rotinas, integridade, histórico, restauração e evidências operacionais." },
  { icon: ShieldCheck, title: "Segurança de endpoints", text: "Visão de proteção, riscos e incidentes para apoiar a resposta técnica por empresa." },
  { icon: MessageCircle, title: "Agente de IA no WhatsApp", text: "Abertura e consulta de chamados por uma conversa simples, inclusive com anexos autorizados." },
  { icon: Accessibility, title: "Acessibilidade e ajuda", text: "Contraste, texto ajustável, redução de movimentos e tutoriais orientados pelo perfil do usuário." },
];

const PROFILES = [
  {
    icon: Shield,
    title: "Administrador",
    text: "Visão consolidada da operação, empresas, ativos, automações, chamados e recursos administrativos.",
  },
  {
    icon: Users,
    title: "Gestor",
    text: "Acompanha chamados, patrimônio, TI Verde e demais módulos autorizados somente nas empresas sob sua responsabilidade.",
  },
  {
    icon: UserRound,
    title: "Usuário",
    text: "Acessa seus próprios chamados, notificações, cofre e outros recursos liberados para seu perfil.",
  },
];

const STEPS = [
  { number: "01", icon: Bot, title: "Conectar", text: "O agente é instalado nos equipamentos autorizados e passa a atualizar o inventário." },
  { number: "02", icon: Eye, title: "Visualizar", text: "Dados técnicos, alertas e atendimentos são organizados em painéis por empresa." },
  { number: "03", icon: Gauge, title: "Analisar", text: "Regras avaliam persistência, gravidade e repetição antes de disparar um alerta." },
  { number: "04", icon: TicketCheck, title: "Atender", text: "O SENTIX pode abrir o chamado automaticamente e direcionar a equipe para a ação necessária." },
];

const FAQS = [
  {
    question: "O SENTIX IA substitui o suporte técnico?",
    answer: "Não. A plataforma organiza informações, automações e atendimentos para que a equipe técnica trabalhe com mais velocidade e contexto. O suporte humano da TEC.IN MSP continua disponível quando necessário.",
  },
  {
    question: "Quais informações o agente coleta?",
    answer: "O agente pode coletar inventário de hardware, software, rede, status e dados operacionais autorizados pela empresa. O escopo é definido conforme a política de cada cliente e os recursos contratados.",
  },
  {
    question: "Os usuários de uma empresa conseguem ver dados de outra?",
    answer: "Não. O acesso é segmentado por empresa, perfil e vínculo do usuário. Gestores visualizam apenas suas empresas e usuários comuns acessam apenas os próprios dados autorizados.",
  },
  {
    question: "O monitoramento é feito sem conhecimento da empresa?",
    answer: "Não. Recursos de monitoramento devem ser utilizados com autorização, política interna e finalidade legítima de suporte, segurança ou gestão. A TEC.IN MSP orienta a configuração adequada para cada ambiente.",
  },
  {
    question: "É possível controlar quando as atualizações acontecem?",
    answer: "Sim. As políticas permitem organizar empresas, equipamentos piloto e janelas de manutenção. A implantação pode ser acompanhada pelo histórico de cada execução.",
  },
  {
    question: "O SENTIX IA pode abrir chamados automaticamente?",
    answer: "Sim. Regras configuráveis podem acompanhar condições como uso elevado de CPU ou memória, pouco espaço em disco, agente offline, falhas de backup e riscos de proteção. Quando a condição permanece ativa pelo período definido, o sistema pode notificar a equipe administrativa e abrir um chamado sem duplicar ocorrências do mesmo ativo.",
  },
  {
    question: "A agenda sincroniza com Outlook e Google Agenda?",
    answer: "Sim. Administradores podem conectar contas Microsoft 365 e Google Agenda autorizadas. Os compromissos externos e as atividades do SENTIX aparecem no mesmo calendário, identificados pela origem. A disponibilidade da sincronização depende da autorização e configuração das contas conectadas.",
  },
  {
    question: "O painel funciona no celular?",
    answer: "Sim. O SENTIX IA possui experiência responsiva e uma navegação mobile dedicada para os recursos adequados a cada perfil.",
  },
  {
    question: "Todos os perfis visualizam os mesmos módulos?",
    answer: "Não. O administrador possui a visão global. O gestor acessa somente as empresas sob sua responsabilidade e recebe, por padrão, os recursos adequados à gestão. O usuário comum vê os próprios chamados e os módulos que foram autorizados. As permissões podem ser ajustadas conforme o contrato e a necessidade da empresa.",
  },
  {
    question: "A plataforma possui recursos de acessibilidade e orientação de uso?",
    answer: "Sim. O site e o painel oferecem contraste reforçado, ajuste do tamanho do texto, redução de movimentos, navegação por teclado e tutoriais contextuais que apresentam os recursos disponíveis para cada perfil.",
  },
  {
    question: "É possível conhecer a plataforma sem expor dados reais?",
    answer: "Sim. O modo demonstração utiliza informações fictícias isoladas da produção para apresentar os principais fluxos com segurança, sem misturar ativos, notificações ou dados reais dos clientes.",
  },
  {
    question: "Como começar?",
    answer: "Solicite uma demonstração. A equipe da TEC.IN MSP entende o cenário, apresenta os módulos relevantes e define uma implantação compatível com a operação da empresa.",
  },
];

const TONE_CLASSES = {
  green: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  blue: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  amber: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  slate: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
};

function ProductPreview({ tab }) {
  return (
    <div className="rounded-2xl border border-border bg-card shadow-2xl shadow-foreground/5 overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-border bg-secondary/30 px-4 sm:px-5 py-3">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-primary/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
          </div>
          <span className="hidden sm:inline text-[11px] font-mono-tech text-foreground/40">prévia ilustrativa da plataforma</span>
        </div>
        <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Plataforma ativa
        </div>
      </div>

      <div className="p-4 sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-primary">{tab.eyebrow}</p>
            <h3 className="mt-1 font-heading text-lg font-bold text-foreground">Visão operacional</h3>
          </div>
          <div className="rounded-lg bg-primary/10 p-2.5">
            <tab.icon className="h-5 w-5 text-primary" />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {tab.stats.map(([label, value]) => (
            <div key={label} className="rounded-xl border border-border bg-background p-3 sm:p-4">
              <div className="truncate text-[10px] sm:text-xs text-foreground/45">{label}</div>
              <div className="mt-1 truncate font-heading text-base sm:text-xl font-bold text-foreground">{value}</div>
            </div>
          ))}
        </div>

        <div className="mt-3 rounded-xl border border-border bg-background overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-3 sm:px-4 py-2.5">
            <span className="text-xs font-semibold text-foreground">Informações recentes</span>
            <span className="text-[10px] text-foreground/40">Atualização contínua</span>
          </div>
          <div className="divide-y divide-border">
            {tab.rows.map((row) => (
              <div key={row.name} className="flex items-center justify-between gap-3 px-3 sm:px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary">
                    <tab.icon className="h-4 w-4 text-foreground/55" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs sm:text-sm font-semibold text-foreground">{row.name}</div>
                    <div className="truncate text-[10px] sm:text-xs text-foreground/45">{row.detail}</div>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] sm:text-[10px] font-semibold ${TONE_CLASSES[row.tone]}`}>
                  {row.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SentixIA() {
  const [activeTabId, setActiveTabId] = useState(PRODUCT_TABS[0].id);
  const [openFaq, setOpenFaq] = useState(0);
  const activeTab = PRODUCT_TABS.find((tab) => tab.id === activeTabId) || PRODUCT_TABS[0];

  useEffect(() => {
    const previousTitle = document.title;
    const description = "SENTIX IA: gestão de ativos, monitoramento proativo, chamados, patches, agenda integrada, patrimônio, TI Verde, segurança, backup e cofre com acesso por perfil.";
    document.title = "SENTIX IA | Plataforma integrada de gestão de TI";

    let metaDescription = document.querySelector('meta[name="description"]');
    const createdMetaDescription = !metaDescription;
    const previousDescription = metaDescription?.getAttribute("content") || "";
    if (!metaDescription) {
      metaDescription = document.createElement("meta");
      metaDescription.setAttribute("name", "description");
      document.head.appendChild(metaDescription);
    }
    metaDescription.setAttribute("content", description);

    const schema = document.createElement("script");
    schema.type = "application/ld+json";
    schema.dataset.sentixSchema = "true";
    schema.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "SENTIX IA",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Windows",
      description,
      provider: { "@type": "Organization", name: "TEC.IN MSP" },
      featureList: [
        "Gestão de ativos",
        "Monitoramento operacional",
        "Alertas proativos e abertura automática de chamados",
        "Automação de patches",
        "Central de chamados",
        "Agenda administrativa com quadros e cartões",
        "Calendário unificado do SENTIX, Microsoft Outlook e Google Agenda",
        "Gestão de patrimônio e ciclo de vida",
        "Indicadores de TI Verde",
        "Segurança de endpoints",
        "Gestão de backup e continuidade",
        "Cofre de credenciais por usuário e empresa",
        "Agente de IA no WhatsApp",
        "Acessibilidade e tutoriais por perfil",
        "Modo demonstração isolado da produção",
        "Operações remotas",
        "Relatórios gerenciais",
      ],
    });
    document.head.appendChild(schema);

    return () => {
      document.title = previousTitle;
      if (createdMetaDescription) {
        metaDescription?.remove();
      } else {
        metaDescription?.setAttribute("content", previousDescription);
      }
      schema.remove();
    };
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden bg-secondary/25 pb-20 pt-36 sm:pt-40 lg:pb-24">
          <div className="absolute inset-0 grid-bg-light opacity-45" />
          <div className="absolute -right-20 top-20 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
          <div className="absolute -left-28 bottom-0 h-96 w-96 rounded-full bg-foreground/5 blur-3xl" />

          <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-6">
            <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16">
              <div>
                <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span className="font-mono-tech text-[11px] font-semibold tracking-[0.18em] text-primary">GESTÃO OPERACIONAL DE TI</span>
                </div>

                <h1 className="max-w-3xl font-heading text-4xl font-bold leading-[1.06] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                  Sua TI visível, organizada e <span className="text-primary">pronta para agir</span>.
                </h1>

                <p className="mt-6 max-w-2xl text-base leading-relaxed text-foreground/60 sm:text-lg">
                  O SENTIX IA reúne ativos, monitoramento, chamados, patches, agenda, patrimônio, TI Verde, segurança, backup e cofre em uma plataforma com controle por empresa e perfil.
                </p>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="liquid-fill relative inline-flex items-center justify-center gap-2 rounded-md bg-primary px-6 py-3.5 font-semibold text-white transition-colors hover:bg-primary/90"
                  >
                    Solicitar demonstração <ArrowRight className="h-4 w-4" />
                  </a>
                  <a
                    href="#visao-da-plataforma"
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-background/70 px-6 py-3.5 font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    Conhecer a plataforma <Eye className="h-4 w-4" />
                  </a>
                </div>

                <div className="mt-9 grid max-w-2xl gap-3 sm:grid-cols-3">
                  {[
                    [RefreshCcw, "Inventário contínuo"],
                    [LockKeyhole, "Acesso por perfil"],
                    [Leaf, "Ciclo de vida e TI Verde"],
                  ].map(([Icon, label]) => (
                    <div key={label} className="flex items-center gap-2 text-xs font-medium text-foreground/55">
                      <Icon className="h-4 w-4 text-primary" />
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="relative">
                <div className="absolute inset-8 rounded-full bg-primary/10 blur-3xl" />
                <div className="relative rounded-3xl border border-border bg-card/95 p-4 shadow-2xl shadow-foreground/10 backdrop-blur sm:p-6">
                  <div className="mb-5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <img src={SENTIX_LOGO} alt="SENTIX IA" className="h-12 w-auto rounded-lg bg-white p-1.5" />
                      <div>
                        <p className="font-heading font-bold text-foreground">Painel executivo</p>
                        <p className="text-xs text-foreground/45">Exemplo ilustrativo do painel</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {[
                      [Cpu, "Ativos acompanhados", "24", "text-blue-600 bg-blue-500/10"],
                      [ShieldCheck, "Endpoints protegidos", "21", "text-emerald-600 bg-emerald-500/10"],
                      [TicketCheck, "Chamados ativos", "5", "text-primary bg-primary/10"],
                      [RefreshCcw, "Políticas de patches", "4", "text-violet-600 bg-violet-500/10"],
                    ].map(([Icon, label, value, color]) => (
                      <div key={label} className="rounded-xl border border-border bg-background p-3 sm:p-4">
                        <div className={`mb-3 flex h-8 w-8 items-center justify-center rounded-lg ${color}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="text-[11px] text-foreground/45">{label}</div>
                        <div className="mt-0.5 font-heading text-xl font-bold text-foreground">{value}</div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 rounded-xl border border-border bg-background p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-foreground">Saúde operacional</span>
                      <span className="text-[10px] text-foreground/40">Última sincronização agora</span>
                    </div>
                    <div className="mt-4 space-y-3">
                      {[
                        ["Ativos online", "87%", "w-[87%] bg-emerald-500"],
                        ["Patches concluídos", "74%", "w-[74%] bg-blue-500"],
                        ["Chamados dentro do SLA", "96%", "w-[96%] bg-primary"],
                      ].map(([label, value, width]) => (
                        <div key={label}>
                          <div className="mb-1.5 flex justify-between text-[10px] text-foreground/50"><span>{label}</span><span>{value}</span></div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-secondary"><div className={`h-full rounded-full ${width}`} /></div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-border bg-card">
          <div className="mx-auto grid max-w-7xl sm:grid-cols-2 lg:grid-cols-4">
            {OUTCOMES.map((item, index) => (
              <div key={item.title} className={`p-6 sm:p-7 ${index > 0 ? "border-t sm:border-t-0 sm:border-l border-border" : ""} ${index === 2 ? "sm:border-l-0 lg:border-l" : ""}`}>
                <item.icon className="mb-3 h-5 w-5 text-primary" />
                <h2 className="font-heading text-sm font-bold text-foreground">{item.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-foreground/50">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="visao-da-plataforma" className="relative overflow-hidden bg-secondary/20 py-20 sm:py-24">
          <div className="absolute inset-0 grid-bg-light opacity-30" />
          <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <div className="font-mono-tech text-xs tracking-[0.22em] text-primary">// VISÃO DA PLATAFORMA</div>
              <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Informação técnica transformada em <span className="text-primary">ação</span>.
              </h2>
              <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-foreground/60 sm:text-lg">
                Navegue pelos principais módulos e veja como o SENTIX IA organiza a rotina da equipe de TI.
              </p>
            </div>

            <div className="mt-10 flex overflow-x-auto rounded-xl border border-border bg-card p-1.5" role="tablist" aria-label="Módulos da plataforma">
              {PRODUCT_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTabId === tab.id}
                  onClick={() => setActiveTabId(tab.id)}
                  className={`flex min-w-fit flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors ${activeTabId === tab.id ? "bg-primary text-white shadow-sm" : "text-foreground/55 hover:bg-secondary hover:text-foreground"}`}
                >
                  <tab.icon className="h-4 w-4" /> {tab.label}
                </button>
              ))}
            </div>

            <div className="mt-8 grid items-center gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-14">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
                  <activeTab.icon className="h-3.5 w-3.5" /> {activeTab.eyebrow}
                </div>
                <h3 className="mt-5 font-heading text-2xl font-bold leading-tight text-foreground sm:text-3xl">{activeTab.title}</h3>
                <p className="mt-4 text-sm leading-relaxed text-foreground/60 sm:text-base">{activeTab.description}</p>
                <ul className="mt-6 space-y-3">
                  {activeTab.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-3 text-sm text-foreground/65">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {bullet}
                    </li>
                  ))}
                </ul>
              </div>
              <ProductPreview tab={activeTab} />
            </div>
          </div>
        </section>

        <section id="modulos" className="bg-background py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-6">
            <div>
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-3xl">
                <div className="font-mono-tech text-xs tracking-[0.22em] text-primary">// MÓDULOS INTEGRADOS</div>
                <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  Uma plataforma para acompanhar a operação de ponta a ponta.
                </h2>
                <p className="mt-5 text-base leading-relaxed text-foreground/60">
                  Cada módulo compartilha contexto com os demais, reduzindo planilhas, cadastros duplicados e buscas manuais.
                </p>
                </div>
                <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-2 text-sm font-bold text-primary hover:text-primary/80">
                  Ver uma demonstração <ArrowRight className="h-4 w-4" />
                </a>
              </div>

              <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {MODULES.map((module) => (
                  <article key={module.title} className="group rounded-2xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg">
                    <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 transition-colors group-hover:bg-primary/15">
                      <module.icon className="h-5 w-5 text-primary" />
                    </div>
                    <h3 className="font-heading font-bold text-foreground">{module.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-foreground/55">{module.text}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="ecossistema" className="relative overflow-hidden border-y border-border bg-secondary/20 py-20 sm:py-24">
          <div className="absolute inset-0 grid-bg-light opacity-30" />
          <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <div className="font-mono-tech text-xs tracking-[0.22em] text-primary">// GESTÃO ALÉM DO SUPORTE</div>
              <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Tecnologia acompanhada durante todo o <span className="text-primary">ciclo de vida</span>.
              </h2>
              <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-foreground/60 sm:text-lg">
                O SENTIX conecta operação, segurança, continuidade, patrimônio e sustentabilidade para que a empresa tome decisões com contexto, histórico e responsabilidade.
              </p>
            </div>

            <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[
                [Archive, "Patrimônio", "Cadastre bens, responsáveis, valores, garantias, documentos, manutenções e movimentações com etiquetas e relatórios."],
                [Leaf, "TI Verde", "Filtre indicadores por empresa e tipo de ativo para acompanhar manutenção, vida útil, reaproveitamento, doação e descarte."],
                [HardDrive, "Backup e continuidade", "Acompanhe rotinas, integridade, histórico, evidências, restauração e eventos relevantes das soluções conectadas."],
                [ShieldCheck, "Segurança", "Visualize proteção dos endpoints, riscos e incidentes conforme a empresa e as permissões do usuário."],
                [MessageCircle, "IA no WhatsApp", "Abra e consulte chamados em uma conversa simples, com identificação do usuário e anexos quando disponíveis."],
                [BookOpenCheck, "Ajuda contextual", "Tutoriais dinâmicos apresentam menus e ações passo a passo de acordo com o perfil e os recursos liberados."],
              ].map(([Icon, title, text]) => (
                <article key={title} className="rounded-2xl border border-border bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mt-5 font-heading text-lg font-bold text-foreground">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-foreground/55">{text}</p>
                </article>
              ))}
            </div>

            <div className="mt-8 grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-3 sm:p-6">
              {[
                [Accessibility, "Acessibilidade", "Contraste, texto ajustável, redução de movimentos e navegação por teclado."],
                [Smartphone, "Experiência mobile", "Recursos essenciais adaptados ao celular conforme o perfil de acesso."],
                [Eye, "Demonstração segura", "Dados fictícios isolados da produção para conhecer os fluxos sem expor clientes."],
              ].map(([Icon, title, text]) => (
                <div key={title} className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10"><Icon className="h-4 w-4 text-primary" /></span>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">{title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-foreground/50">{text}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap justify-center gap-5 text-sm font-semibold">
              <Link to="/ti-verde" className="inline-flex items-center gap-2 text-primary hover:text-primary/80">Conhecer a TI Verde <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/acessibilidade" className="inline-flex items-center gap-2 text-primary hover:text-primary/80">Declaração de acessibilidade <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </div>
        </section>

        <section id="agenda-integrada" className="relative overflow-hidden bg-secondary/25 py-20 sm:py-24">
          <div className="absolute inset-0 grid-bg-light opacity-30" />
          <div className="absolute -left-24 top-16 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />

          <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-6 lg:grid-cols-[0.92fr_1.08fr] lg:gap-16">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-primary" />
                <span className="font-mono-tech text-[11px] font-semibold tracking-[0.18em] text-primary">AGENDA INTEGRADA</span>
              </div>
              <h2 className="mt-5 font-heading text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Planejamento do SENTIX, Outlook e Google <span className="text-primary">no mesmo calendário.</span>
              </h2>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-foreground/60 sm:text-lg">
                A área administrativa combina quadros visuais, cartões e compromissos sincronizados. Cada item mantém sua origem identificada para sua equipe planejar atividades sem alternar entre várias agendas.
              </p>

              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  [CalendarClock, "Quadros e cartões", "Organize atividades em colunas, mova cartões e acompanhe prazos."],
                  [RefreshCcw, "Sincronização", "Conecte contas autorizadas do Microsoft 365 e Google Agenda."],
                  [BellRing, "Lembretes inteligentes", "Visualize os próximos compromissos e receba avisos antecipados."],
                  [Building2, "Contexto operacional", "Relacione atividades a clientes, técnicos e chamados quando necessário."],
                ].map(([Icon, title, text]) => (
                  <div key={title} className="rounded-2xl border border-border bg-card p-4">
                    <Icon className="h-5 w-5 text-primary" />
                    <h3 className="mt-3 text-sm font-bold text-foreground">{title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-foreground/50">{text}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-2xl shadow-foreground/10">
              <div className="flex flex-col gap-4 border-b border-border bg-secondary/35 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                    <CalendarClock className="h-5 w-5 text-primary" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-foreground">Calendário unificado</div>
                    <div className="text-[10px] text-foreground/40">Visão administrativa ilustrativa</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[9px] font-semibold">
                  <span className="rounded-full bg-primary/10 px-2 py-1 text-primary">SENTIX</span>
                  <span className="rounded-full bg-blue-500/10 px-2 py-1 text-blue-700 dark:text-blue-300">OUTLOOK</span>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-emerald-700 dark:text-emerald-300">GOOGLE</span>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <div className="grid grid-cols-7 gap-1.5 text-center text-[9px] font-semibold text-foreground/35 sm:gap-2">
                  {['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'].map((day) => (
                    <div key={day} className="rounded-lg border border-border bg-background py-2">{day}</div>
                  ))}
                </div>

                <div className="mt-4 space-y-3">
                  {[
                    ["08 AGO", "Reunião de alinhamento", "Outlook · 14:00", "border-blue-500/30 bg-blue-500/5", "text-blue-700 dark:text-blue-300"],
                    ["09 AGO", "Visita técnica — Cliente Delta", "SENTIX · 09:30", "border-primary/30 bg-primary/5", "text-primary"],
                    ["12 AGO", "Revisão mensal de indicadores", "Google Agenda · 16:00", "border-emerald-500/30 bg-emerald-500/5", "text-emerald-700 dark:text-emerald-300"],
                  ].map(([date, title, source, boxTone, textTone]) => (
                    <div key={title} className={`flex items-center gap-3 rounded-xl border p-3.5 ${boxTone}`}>
                      <span className="w-12 shrink-0 font-mono-tech text-[10px] font-bold text-foreground/45">{date}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-foreground sm:text-sm">{title}</div>
                        <div className={`mt-0.5 text-[10px] font-semibold ${textTone}`}>{source}</div>
                      </div>
                      <CheckCircle2 className={`h-4 w-4 shrink-0 ${textTone}`} />
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-3">
                  {["Múltiplas contas", "Recorrência anual", "Avisos de feriados"].map((label) => (
                    <div key={label} className="flex items-center gap-1.5 text-[10px] font-semibold text-foreground/50">
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> {label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden bg-secondary/25 py-20 sm:py-24">
          <div className="absolute inset-0 grid-bg-light opacity-30" />
          <div className="absolute -right-20 top-8 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-6 lg:grid-cols-[0.92fr_1.08fr] lg:gap-16">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5">
                <Bot className="h-3.5 w-3.5 text-primary" />
                <span className="font-mono-tech text-[11px] font-semibold tracking-[0.18em] text-primary">AUTOMAÇÃO PROATIVA</span>
              </div>
              <h2 className="mt-5 font-heading text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                O agente identifica. O SENTIX prioriza. <span className="text-primary">Sua equipe age.</span>
              </h2>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-foreground/60 sm:text-lg">
                Condições técnicas deixam de ser apenas números no painel. O SENTIX aplica limites, tempo de persistência e antirrepetição para transformar sinais relevantes em atendimentos rastreáveis.
              </p>

              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  [Gauge, "Limites configuráveis", "Defina quando cada condição realmente exige atenção."],
                  [Clock3, "Validação por tempo", "Evita chamados causados por picos rápidos e passageiros."],
                  [TicketCheck, "Chamado automático", "O atendimento já nasce vinculado ao ativo e à empresa."],
                  [BellRing, "Alerta direcionado", "A equipe administrativa recebe o aviso para começar a agir."],
                ].map(([Icon, title, text]) => (
                  <div key={title} className="rounded-2xl border border-border bg-card p-4">
                    <Icon className="h-5 w-5 text-primary" />
                    <h3 className="mt-3 text-sm font-bold text-foreground">{title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-foreground/50">{text}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-2xl shadow-foreground/10">
              <div className="flex items-center justify-between gap-4 border-b border-border bg-secondary/35 px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                    <Activity className="h-5 w-5 text-primary" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-foreground">Análise automática</div>
                    <div className="text-[10px] text-foreground/40">Exemplo ilustrativo de regras em execução</div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Ativa
                </span>
              </div>

              <div className="p-5 sm:p-6">
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {[["Regras", "8"], ["Observando", "2"], ["Chamados", "1"]].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-border bg-background p-3 text-center">
                      <div className="text-[10px] text-foreground/40">{label}</div>
                      <div className="mt-1 font-heading text-xl font-bold text-foreground">{value}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 space-y-3">
                  {[
                    [AlertTriangle, "Disco acima de 90%", "NOTE-FINANCEIRO", "Chamado criado", "text-amber-700 bg-amber-500/10 dark:text-amber-300"],
                    [Cpu, "CPU crítica persistente", "SRV-APLICACAO", "Observando", "text-blue-700 bg-blue-500/10 dark:text-blue-300"],
                    [ShieldCheck, "Proteção normalizada", "PC-COMERCIAL", "Resolvido", "text-emerald-700 bg-emerald-500/10 dark:text-emerald-300"],
                  ].map(([Icon, title, asset, status, tone]) => (
                    <div key={title} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary">
                        <Icon className="h-4 w-4 text-foreground/55" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-foreground sm:text-sm">{title}</div>
                        <div className="mt-0.5 truncate font-mono-tech text-[10px] text-foreground/40">{asset}</div>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold ${tone}`}>{status}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-3">
                  {["Sem duplicidade", "Por ativo e empresa", "Resolução configurável"].map((label) => (
                    <div key={label} className="flex items-center gap-1.5 text-[10px] font-semibold text-foreground/50">
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> {label}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden bg-foreground py-20 text-white sm:py-24">
          <div className="absolute -right-16 top-0 h-80 w-80 rounded-full bg-primary/20 blur-3xl" />
          <div className="absolute -left-20 bottom-0 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-6 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="font-mono-tech text-xs tracking-[0.22em] text-primary">// AUTOMAÇÃO DE PATCHES</div>
              <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
                Atualize com método, não no improviso.
              </h2>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-white/60 sm:text-lg">
                Organize o ciclo de atualizações por empresa, valide primeiro em equipamentos piloto e acompanhe o resultado de cada execução.
              </p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  [Building2, "Políticas por empresa"],
                  [CalendarClock, "Janelas de manutenção"],
                  [Laptop, "Grupos piloto"],
                  [BarChart3, "Histórico de execução"],
                ].map(([Icon, label]) => (
                  <div key={label} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-4">
                    <Icon className="h-5 w-5 text-primary" />
                    <span className="text-sm font-semibold text-white/80">{label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/5 p-5 shadow-2xl backdrop-blur sm:p-7">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold">Política de atualização</div>
                  <div className="mt-0.5 text-xs text-white/40">Implantação gradual por empresa</div>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">Ativa</span>
              </div>
              <div className="space-y-3">
                {[
                  ["1", "Validar em equipamentos piloto", "Concluído", "text-emerald-300"],
                  ["2", "Aguardar janela de manutenção", "Programado", "text-blue-300"],
                  ["3", "Implantar nos demais equipamentos", "Pendente", "text-white/45"],
                  ["4", "Registrar resultado e falhas", "Automático", "text-violet-300"],
                ].map(([number, label, status, color]) => (
                  <div key={number} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/10 p-3.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/20 font-mono-tech text-xs font-bold text-primary">{number}</span>
                    <span className="min-w-0 flex-1 text-xs font-medium text-white/75 sm:text-sm">{label}</span>
                    <span className={`shrink-0 text-[10px] font-semibold ${color}`}>{status}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="bg-background py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <div className="font-mono-tech text-xs tracking-[0.22em] text-primary">// CONFORMIDADE EM BACKUP</div>
              <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                Plataformas de backup alinhadas a padrões reconhecidos.
              </h2>
              <p className="mt-5 text-base leading-relaxed text-foreground/60">
                A TEC.IN MSP utiliza plataformas e provedores de backup que disponibilizam controles, recursos e certificações relevantes para diferentes necessidades de proteção de dados.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {BACKUP_STANDARDS.map((standard) => (
                <article key={standard.label} className="rounded-2xl border border-border bg-card p-5 text-center transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                    <standard.icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="mt-4 font-heading text-xl font-bold text-foreground">{standard.label}</h3>
                  <p className="mt-1 text-xs font-semibold text-primary">{standard.subtitle}</p>
                  <p className="mt-3 text-xs leading-relaxed text-foreground/55">{standard.text}</p>
                </article>
              ))}
            </div>

            <div className="mt-6 rounded-xl border border-border bg-secondary/30 p-4 text-center text-xs leading-relaxed text-foreground/55">
              As certificações e relatórios pertencem aos respectivos provedores e plataformas de backup. Disponibilidade, escopo e aplicabilidade podem variar conforme serviço, região e contrato. Evidências podem ser apresentadas durante a avaliação da solução.
            </div>

            <div className="mt-7 text-center">
              <Link to="/servicos" className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:text-primary/80">
                Conhecer as soluções de backup <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <section id="privacidade" className="bg-secondary/20 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <div className="font-mono-tech text-xs tracking-[0.22em] text-primary">// CONTROLE & PRIVACIDADE</div>
              <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                Cada pessoa vê o que precisa. Cada empresa mantém seu contexto.
              </h2>
              <p className="mt-5 text-base leading-relaxed text-foreground/60">
                A plataforma organiza o acesso por perfil, empresa e vínculo do usuário, apoiando uma operação responsável e rastreável.
              </p>
            </div>

            <div className="mt-10 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="rounded-3xl border border-border bg-card p-6 sm:p-8">
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    [Building2, "Separação por empresa", "Chamados, ativos e notificações são apresentados conforme os vínculos autorizados."],
                    [LockKeyhole, "Controle por perfil", "Administrador, gestor e usuário possuem visões compatíveis com suas responsabilidades."],
                    [Eye, "Rastreabilidade", "Históricos ajudam a acompanhar atendimentos, ações e visualizações relevantes."],
                    [ShieldCheck, "Uso responsável", "Recursos de monitoramento devem seguir autorização, finalidade legítima e política interna."],
                  ].map(([Icon, title, text]) => (
                    <div key={title} className="rounded-2xl bg-secondary/35 p-5">
                      <Icon className="h-5 w-5 text-primary" />
                      <h3 className="mt-4 font-heading text-sm font-bold text-foreground">{title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-foreground/55">{text}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-primary/20 bg-primary/5 p-6 sm:p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-white">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h3 className="mt-6 font-heading text-2xl font-bold text-foreground">Cofre de acessos organizado.</h3>
                <p className="mt-3 text-sm leading-relaxed text-foreground/60">
                  Credenciais podem ser distribuídas por empresa e usuário, com acesso controlado e histórico de visualizações para apoiar a rotina operacional.
                </p>
                <ul className="mt-6 space-y-3">
                  {["Organização por empresa", "Cofre individual por usuário", "Registro de visualizações", "Recuperação administrativa controlada"].map((item) => (
                    <li key={item} className="flex items-center gap-2 text-sm text-foreground/65"><CheckCircle2 className="h-4 w-4 text-primary" /> {item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-background py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
              <div>
                <div className="font-mono-tech text-xs tracking-[0.22em] text-primary">// EXPERIÊNCIA POR PERFIL</div>
                <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  A informação certa para cada responsabilidade.
                </h2>
              <p className="mt-5 text-base leading-relaxed text-foreground/60">
                  A navegação se adapta ao perfil para simplificar o uso sem misturar responsabilidades ou empresas. Recursos adicionais podem ser liberados individualmente conforme a necessidade.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {PROFILES.map((profile) => (
                  <article key={profile.title} className="rounded-2xl border border-border bg-card p-5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                      <profile.icon className="h-5 w-5 text-primary" />
                    </div>
                    <h3 className="mt-5 font-heading font-bold text-foreground">{profile.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-foreground/55">{profile.text}</p>
                  </article>
                ))}
              </div>
            </div>

            <div className="mt-16 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step) => (
                <div key={step.number} className="relative rounded-2xl border border-border bg-secondary/20 p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                      <step.icon className="h-5 w-5 text-primary" />
                    </div>
                    <span className="font-mono-tech text-xl font-bold text-foreground/10">{step.number}</span>
                  </div>
                  <h3 className="mt-5 font-heading font-bold text-foreground">{step.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-foreground/55">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-secondary/25 py-20 sm:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-6 lg:grid-cols-[0.72fr_1.28fr] lg:gap-16">
            <div>
              <div className="font-mono-tech text-xs tracking-[0.22em] text-primary">// PERGUNTAS FREQUENTES</div>
              <h2 className="mt-4 font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                O que sua empresa precisa saber antes de começar.
              </h2>
              <p className="mt-5 text-base leading-relaxed text-foreground/60">
                Transparência sobre funcionamento, acesso e implantação faz parte de uma boa gestão de TI.
              </p>
            </div>

            <div className="space-y-3">
              {FAQS.map((faq, index) => {
                const isOpen = openFaq === index;
                return (
                  <div key={faq.question} className="overflow-hidden rounded-xl border border-border bg-card">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? -1 : index)}
                      className="flex w-full items-center justify-between gap-4 p-5 text-left transition-colors hover:bg-secondary/30"
                    >
                      <span className="text-sm font-semibold text-foreground">{faq.question}</span>
                      <ChevronDown className={`h-5 w-5 shrink-0 text-primary transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    </button>
                    {isOpen && <div className="px-5 pb-5 text-sm leading-relaxed text-foreground/60">{faq.answer}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="bg-background py-20 sm:py-24">
          <div className="mx-auto max-w-5xl px-5 sm:px-6">
            <div className="relative overflow-hidden rounded-3xl bg-foreground px-6 py-12 text-center text-white sm:px-12 sm:py-16">
              <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-primary/25 blur-3xl" />
              <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-primary/15 blur-3xl" />
              <div className="relative z-10">
                <Monitor className="mx-auto h-10 w-10 text-primary" />
                <h2 className="mx-auto mt-5 max-w-2xl font-heading text-3xl font-bold tracking-tight sm:text-4xl">
                  Veja o SENTIX IA aplicado à realidade da sua empresa.
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/60 sm:text-base">
                  Agende uma demonstração com a TEC.IN MSP e conheça os módulos mais relevantes para sua operação.
                </p>
                <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                  <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-7 py-3.5 font-semibold text-white transition-colors hover:bg-primary/90">
                    <MessageCircle className="h-4 w-4" /> Agendar demonstração
                  </a>
                  <Link to="/contato" className="inline-flex items-center justify-center gap-2 rounded-md border border-white/20 px-7 py-3.5 font-semibold text-white/80 transition-colors hover:border-primary hover:text-white">
                    Falar com especialista <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-secondary/25">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-6">
          <div className="grid gap-8 md:grid-cols-[1.2fr_0.8fr_0.8fr]">
            <div>
              <div className="flex items-center gap-4">
                <img src={SENTIX_LOGO} alt="SENTIX IA" loading="lazy" decoding="async" className="h-14 w-auto rounded-lg bg-white p-1.5" />
                <span className="h-8 w-px bg-border" />
                <img src={TECIN_LOGO} alt="TEC.IN MSP" loading="lazy" decoding="async" className="h-14 w-auto" />
              </div>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-foreground/55">
                Tecnologia desenvolvida pela TEC.IN MSP para transformar inventário, monitoramento, atendimento e planejamento em uma operação de TI mais organizada.
              </p>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-foreground">Plataforma</h3>
              <div className="mt-4 space-y-2.5 text-sm text-foreground/55">
                <a href="#visao-da-plataforma" className="block hover:text-primary">Visão geral</a>
                <a href="#modulos" className="block hover:text-primary">Módulos</a>
                <a href="#ecossistema" className="block hover:text-primary">Patrimônio, TI Verde e segurança</a>
                <a href="#agenda-integrada" className="block hover:text-primary">Agenda integrada</a>
                <a href="#privacidade" className="block hover:text-primary">Controle e privacidade</a>
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-foreground">Contato</h3>
              <div className="mt-4 space-y-2.5 text-sm text-foreground/55">
                <a href="mailto:contato@tecinmsp.com.br" className="block hover:text-primary">contato@tecinmsp.com.br</a>
                <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="block hover:text-primary">+55 19 3199-1671</a>
                <Link to="/contato" className="block hover:text-primary">Formulário de contato</Link>
              </div>
            </div>
          </div>
          <div className="mt-9 flex flex-col gap-3 border-t border-border pt-5 text-xs text-foreground/40 sm:flex-row sm:items-center sm:justify-between">
            <span>© 2026 TEC.IN MSP · Todos os direitos reservados</span>
            <span>SENTIX IA · Inteligência em Gestão de TI</span>
          </div>
        </div>
      </footer>

      <FloatingWhatsApp />
    </div>
  );
}
