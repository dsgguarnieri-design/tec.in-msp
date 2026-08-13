import { hasPermission } from "@/utils/permissions";

const ROLE_LABELS = {
  admin: "Administrador",
  gestor: "Gestor",
  tecnico: "Técnico",
  user: "Usuário",
};

const step = (id, title, description, selector, route) => ({ id, title, description, selector, route });

export function getRoleLabel(user) {
  return ROLE_LABELS[user?.role] || ROLE_LABELS.user;
}

export function getTutorialCatalog(user, isDemoMode = false) {
  const can = (permission) => hasPermission(user, permission);
  const tours = [];

  const overviewSteps = [
    step("dashboard", "Seu painel", "Aqui você acompanha os indicadores e acessa as principais rotinas do SENTIX.", '[data-tour="nav-dashboard"]', "/intranet"),
  ];
  if (can("assets.read")) overviewSteps.push(step("assets", "Ativos", "Consulte computadores, servidores, inventário, status do agente e ações permitidas ao seu perfil.", '[data-tour="nav-assets"]', "/intranet/ativos"));
  if (can("monitoring.read")) overviewSteps.push(step("monitoring", "Monitoramento", "Acompanhe sessões, atividades, alertas e a saúde operacional dos ativos autorizados.", '[data-tour="nav-monitoring"]', "/intranet/monitoramento"));
  if (can("backup.read")) overviewSteps.push(step("backup", "Backup", "Visualize operações, históricos e indicadores de continuidade das empresas às quais você tem acesso.", '[data-tour="nav-backup"]', "/intranet/backup"));
  if (can("security.read")) overviewSteps.push(step("security", "Segurança", "Veja a postura de proteção dos endpoints e os alertas que exigem atenção.", '[data-tour="nav-security"]', "/intranet/seguranca"));
  if (can("vault.read")) overviewSteps.push(step("vault", user?.role === "admin" ? "Cofre" : "Meu Cofre", "Acesse credenciais protegidas de acordo com as permissões do seu perfil.", '[data-tour="nav-vault"]', user?.role === "admin" ? "/intranet/cofre" : "/intranet"));
  if (can("agenda.read")) overviewSteps.push(step("agenda", "Agenda", "Organize cartões e compromissos e, quando configurado, sincronize calendários externos.", '[data-tour="nav-agenda"]', "/intranet/agenda"));
  overviewSteps.push(step("notifications", "Notificações", "O sininho reúne somente avisos destinados à sua conta e às empresas permitidas.", '[data-tour="notifications"]'));
  overviewSteps.push(step("account", "Conta e preferências", "No menu do usuário você altera tema e senha, envia feedback e pode abrir novamente esta ajuda.", '[data-tour="user-menu"]'));

  tours.push({
    id: `complete-${user?.role || "user"}`,
    title: `Tour completo — ${getRoleLabel(user)}`,
    description: "Conheça os recursos disponíveis para o seu perfil.",
    duration: `${Math.max(2, Math.ceil(overviewSteps.length * 0.6))} min`,
    steps: overviewSteps,
  });

  tours.push({
    id: "tickets",
    title: "Chamados e atendimento",
    description: user?.role === "admin"
      ? "Fila, prioridades, cronômetro, respostas e histórico."
      : user?.role === "gestor"
        ? "Acompanhe os chamados da empresa e interaja com o atendimento."
        : "Abra, acompanhe e responda aos seus próprios chamados.",
    duration: "2 min",
    steps: [
      step("tickets-dashboard", "Fila e chamados", "O painel exibe os chamados permitidos para o seu perfil. Usuários comuns veem apenas os próprios; gestores veem os da sua empresa.", '[data-tour="nav-dashboard"]', "/intranet"),
      step("tickets-content", "Acompanhe o atendimento", "Use os cartões para abrir detalhes, enviar mensagens, consultar o andamento e concluir o chamado quando aplicável.", '[data-tour="page-content"]', "/intranet"),
      step("tickets-notifications", "Avisos do chamado", "Novas mensagens e mudanças importantes aparecem nas notificações destinadas à sua conta.", '[data-tour="notifications"]'),
    ],
  });

  if (can("assets.read")) tours.push({
    id: "assets",
    title: "Ativos e agente",
    description: "Inventário, status, vínculo e ferramentas remotas.",
    duration: "2 min",
    steps: [
      step("assets-nav", "Gestão de ativos", "Entre aqui para localizar rapidamente uma máquina por empresa, hostname, tipo ou status.", '[data-tour="nav-assets"]', "/intranet/ativos"),
      step("assets-page", "Detalhes e ações", "Selecione um ativo para consultar hardware, software, usuário, versão do agente e as ações autorizadas ao seu perfil.", '[data-tour="page-content"]', "/intranet/ativos"),
      step("assets-alerts", "Acompanhe os alertas", "Atualizações do agente, indisponibilidade e outras ocorrências relevantes também podem gerar notificações.", '[data-tour="notifications"]'),
    ],
  });

  if (can("monitoring.read")) tours.push({
    id: "monitoring",
    title: "Monitoramento e alertas",
    description: "Atividades, sessões, capturas e automações.",
    duration: "2 min",
    steps: [
      step("monitoring-nav", "Monitoramento", "Acesse a visão operacional dos ativos permitidos ao seu perfil.", '[data-tour="nav-monitoring"]', "/intranet/monitoramento"),
      step("monitoring-page", "Filtros e indicadores", "Filtre por ativo e período para analisar atividades, sessões, capturas e alertas com mais precisão.", '[data-tour="page-content"]', "/intranet/monitoramento"),
    ],
  });

  if (can("agenda.read")) tours.push({
    id: "agenda",
    title: "Agenda e calendário",
    description: "Quadros, cartões, compromissos e sincronizações.",
    duration: "2 min",
    steps: [
      step("agenda-nav", "Agenda", "O ícone também sinaliza compromissos das próximas 24 horas.", '[data-tour="nav-agenda"]', "/intranet/agenda"),
      step("agenda-page", "Uma agenda, várias visões", "Alterne entre quadro, calendário e lista. Use filtros para separar SENTIX, Outlook, Google, clientes, técnicos e feriados.", '[data-tour="page-content"]', "/intranet/agenda"),
    ],
  });

  if (user?.role === "admin") tours.push({
    id: "administration",
    title: "Administração do SENTIX",
    description: "Empresas, usuários, permissões e demonstração.",
    duration: "3 min",
    steps: [
      step("manage", "Menu Gerenciar", "Cadastre empresas, compartilhe acessos, administre usuários e abra os recursos administrativos.", '[data-tour="nav-manage"]'),
      step("demo", "Modo Demonstração", isDemoMode ? "O modo demo está ativo e mantém os dados fictícios separados da produção." : "Use este modo para apresentar o SENTIX com dados fictícios, sem expor informações de produção.", '[data-tour="demo-mode"]'),
      step("notifications-admin", "Central de notificações", "Administradores recebem os alertas globais da operação; os demais perfis recebem somente o que suas permissões permitem.", '[data-tour="notifications"]'),
      step("help", "Ajuda sempre disponível", "Use este botão para rever o tour completo ou abrir um tutorial específico.", '[data-tour="tutorial-button"]'),
    ],
  });

  return tours;
}
