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

function getRoleSummary(user) {
  if (user?.role === "admin") return "Acesso global: todas as empresas, cadastros, configurações e operações administrativas.";
  if (user?.role === "gestor") return "Acesso limitado à empresa vinculada: acompanha os chamados da empresa e gerencia os recursos liberados ao perfil.";
  if (user?.role === "tecnico") return "Acesso operacional somente às empresas e aos recursos autorizados, sem administração global.";
  return "Acesso individual: chamados próprios e dados compartilhados diretamente com a sua conta.";
}

const tour = (id, title, description, duration, access, details, steps) => ({
  id, title, description, duration, access, details, steps,
});

export function getTutorialCatalog(user, isDemoMode = false) {
  const can = (permission) => hasPermission(user, permission);
  const isAdmin = user?.role === "admin";
  const roleSummary = getRoleSummary(user);
  const tours = [];

  const overviewSteps = [
    step("dashboard", "Seu painel", "O painel reúne indicadores, chamados e atalhos compatíveis com o seu perfil.", '[data-tour="nav-dashboard"]', "/intranet"),
  ];
  if (can("assets.read")) overviewSteps.push(step("assets", "Ativos", "Consulte inventário técnico, status dos agentes e as ações liberadas para sua conta.", '[data-tour="nav-assets"]', "/intranet/ativos"));
  if (can("monitoring.read")) overviewSteps.push(step("monitoring", "Monitoramento", "Acompanhe sessões, atividades, capturas e alertas dos ativos permitidos.", '[data-tour="nav-monitoring"]', "/intranet/monitoramento"));
  if (can("backup.read")) overviewSteps.push(step("backup", "Backup", "Consulte jobs, histórico, armazenamento e continuidade.", '[data-tour="nav-backup"]', "/intranet/backup"));
  if (can("security.read")) overviewSteps.push(step("security", "Segurança", "Veja a proteção dos endpoints e ocorrências que exigem atenção.", '[data-tour="nav-security"]', "/intranet/seguranca"));
  if (can("vault.read")) overviewSteps.push(step("vault", isAdmin ? "Cofre" : "Meu Cofre", "Credenciais são exibidas somente após desbloqueio e conforme o compartilhamento permitido.", '[data-tour="nav-vault"]', isAdmin ? "/intranet/cofre" : "/intranet"));
  if (can("patrimonio.read")) overviewSteps.push(step("patrimonio", "Patrimônio", "Controle itens físicos, etiquetas, responsáveis, valores, garantia e documentos.", '[data-tour="nav-patrimonio"]', "/intranet/patrimonio"));
  if (can("agenda.read")) overviewSteps.push(step("agenda", "Agenda", "Organize quadros e compromissos e sincronize calendários externos.", '[data-tour="nav-agenda"]', "/intranet/agenda"));
  overviewSteps.push(step("notifications", "Notificações", "O sininho reúne apenas os avisos destinados à sua conta e ao seu escopo de empresas.", '[data-tour="notifications"]'));
  overviewSteps.push(step("account", "Conta, preferências e ajuda", "No menu do usuário você altera tema e senha, envia feedback e reabre este guia.", '[data-tour="user-menu"]'));

  tours.push(tour(
    `complete-${user?.role || "user"}`,
    `Visão geral — ${getRoleLabel(user)}`,
    "Comece aqui para entender a navegação e o alcance da sua conta.",
    `${Math.max(3, Math.ceil(overviewSteps.length * 0.6))} min`,
    roleSummary,
    [
      "O menu é montado pelas permissões efetivas da sua conta.",
      "Permissões personalizadas podem ampliar ou reduzir o padrão do perfil.",
      "Dados de empresas diferentes permanecem separados; somente o administrador possui visão global.",
      "As mesmas regras de acesso valem nas versões desktop e mobile.",
    ],
    overviewSteps,
  ));

  if (can("tickets.read")) tours.push(tour(
    "tickets",
    "Chamados e atendimento",
    "Abertura, fila, mensagens, histórico, SLA e conclusão.",
    "4 min",
    isAdmin ? "Admin vê e administra todos os chamados." : user?.role === "gestor" ? "Gestor vê os chamados da própria empresa." : "Usuário comum vê somente os próprios chamados; técnico vê apenas o escopo autorizado.",
    [
      "Abra um chamado com categoria, prioridade, descrição, anexos e máquina vinculada quando disponível.",
      "A conversa registra mensagens, anexos, notas internas da equipe, checklist e histórico de alterações.",
      "Atendimentos podem ser locais ou remotos; o cronômetro registra o tempo de suporte.",
      "Chamados automáticos são criados por alertas operacionais e não entram no SLA convencional.",
      "Ao concluir, o cliente pode fechar e avaliar; a avaliação é opcional.",
      "Notificações e mensagens respeitam o mesmo isolamento do chamado.",
    ],
    [
      step("tickets-dashboard", "Fila de atendimentos", "A fila mostra apenas os chamados que a sua conta pode acessar, com prioridade, empresa, tipo e tempo.", '[data-tour="nav-dashboard"]', "/intranet"),
      step("tickets-content", "Detalhes do chamado", "Abra um cartão para conversar, anexar arquivos, consultar histórico e checklist e acompanhar o status.", '[data-tour="page-content"]', "/intranet"),
      step("tickets-notifications", "Avisos do atendimento", "Novas mensagens, mudanças e lembretes de fechamento aparecem somente para os destinatários corretos.", '[data-tour="notifications"]'),
    ],
  ));

  if (can("assets.read")) tours.push(tour(
    "assets",
    "Ativos e agente",
    "Inventário técnico, vínculo de usuário, agente e gestão remota.",
    "4 min",
    can("assets.write") ? "Sua conta pode visualizar e executar ações de gestão nos ativos autorizados." : "Sua conta possui consulta dos ativos autorizados, sem alterações administrativas.",
    [
      "Pesquise por hostname, IP, empresa, tipo, status físico ou virtual e versão do agente.",
      "O detalhe reúne hardware, sistema, software, usuários Windows, garantia e histórico de coleta.",
      "Ativos podem ser vinculados a usuários do painel para restringir a visualização.",
      "Ações remotas incluem comandos, energia, processos, serviços, captura, remoção de software e bloqueios quando suportados pelo agente.",
      "A versão e o último heartbeat indicam atualização e disponibilidade reais do agente.",
      "Políticas de patches permitem verificar e implantar atualizações em janelas controladas.",
    ],
    [
      step("assets-nav", "Gestão de ativos", "Use esta área para localizar máquinas e acompanhar o estado do agente.", '[data-tour="nav-assets"]', "/intranet/ativos"),
      step("assets-page", "Inventário e ações", "Selecione um ativo para abrir o painel detalhado e ver somente as ações permitidas ao seu perfil.", '[data-tour="page-content"]', "/intranet/ativos"),
      step("assets-alerts", "Atualizações e alertas", "Versão desatualizada, equipamento offline e falhas remotas podem gerar indicadores e notificações.", '[data-tour="notifications"]'),
    ],
  ));

  if (can("monitoring.read")) tours.push(tour(
    "monitoring",
    "Monitoramento e automações",
    "Atividades, sessões, capturas, falhas e abertura automática de chamados.",
    "3 min",
    "Os dados exibidos são limitados aos ativos e empresas autorizados para a conta.",
    [
      "Filtre por ativo e período para investigar sessões, usuários, aplicações e sites.",
      "Indicadores destacam atividade, tempo total, usuários únicos, agentes desatualizados e falhas remotas.",
      "Capturas podem ser visualizadas em detalhe e removidas por quem tiver autorização.",
      "Automações podem detectar agente offline, disco cheio, proteção em risco e outras condições.",
      "Alertas configurados podem abrir chamados automáticos e notificar somente administradores.",
    ],
    [
      step("monitoring-nav", "Monitoramento", "Abra a visão operacional dos ativos permitidos.", '[data-tour="nav-monitoring"]', "/intranet/monitoramento"),
      step("monitoring-page", "Filtros, gráficos e eventos", "Use os filtros antes de analisar indicadores, distribuição, capturas e alertas.", '[data-tour="page-content"]', "/intranet/monitoramento"),
    ],
  ));

  if (can("backup.read")) tours.push(tour(
    "backup",
    "Backup e continuidade",
    "Jobs, armazenamento, histórico e alertas de proteção.",
    "3 min",
    can("backup.write") ? "Sua conta pode consultar e gerenciar configurações de backup." : "Sua conta possui consulta, sem alteração de jobs ou armazenamento.",
    [
      "Acompanhe jobs, último resultado, próxima execução, volume protegido e histórico.",
      "Use filtros por empresa e status para identificar falhas ou execuções pendentes.",
      "Conexões de armazenamento e rotinas de backup exigem permissão de escrita.",
      "Falhas críticas devem ser investigadas antes de considerar o ambiente protegido.",
    ],
    [
      step("backup-nav", "Painel de backup", "Consulte a continuidade das empresas disponíveis para sua conta.", '[data-tour="nav-backup"]', "/intranet/backup"),
      step("backup-page", "Jobs e histórico", "Revise status, datas e detalhes antes de agir sobre um alerta.", '[data-tour="page-content"]', "/intranet/backup"),
    ],
  ));

  if (can("security.read")) tours.push(tour(
    "security",
    "Segurança de endpoints",
    "Proteção, risco, alertas e ações de resposta.",
    "3 min",
    can("security.write") ? "Sua conta pode consultar e executar ações de segurança." : "Sua conta pode consultar a postura de segurança, sem executar mudanças.",
    [
      "Os indicadores separam endpoints protegidos, em risco e desprotegidos.",
      "Consulte agente de proteção, última atualização, ameaças e situação por equipamento.",
      "Ações de resposta só aparecem para perfis autorizados.",
      "Ocorrências relevantes podem alimentar alertas, notificações e chamados automáticos.",
    ],
    [
      step("security-nav", "Segurança", "Acesse a postura consolidada dos endpoints permitidos.", '[data-tour="nav-security"]', "/intranet/seguranca"),
      step("security-page", "Riscos e respostas", "Abra os detalhes de um endpoint para entender a causa antes de executar uma ação.", '[data-tour="page-content"]', "/intranet/seguranca"),
    ],
  ));

  if (can("vault.read")) tours.push(tour(
    "vault",
    "Cofre de credenciais",
    "Credenciais criptografadas, compartilhamento e senha de descriptografia.",
    "3 min",
    can("vault.write") ? "Sua conta pode consultar e manter as credenciais liberadas." : "Sua conta pode somente consultar as credenciais liberadas.",
    [
      "A senha do cofre protege a descriptografia e é independente da senha de login.",
      "Credenciais podem ser organizadas por empresa, tipo e nível de compartilhamento.",
      "A senha de descriptografia pode ser alterada após validar a senha atual.",
      "Administradores acessam o cofre administrativo; outros perfis usam o Meu Cofre conforme compartilhamento.",
      "Nunca envie a senha de descriptografia em chamados, mensagens ou e-mail.",
    ],
    [
      step("vault-nav", isAdmin ? "Cofre administrativo" : "Meu Cofre", "Abra o cofre e informe a senha de descriptografia quando solicitado.", '[data-tour="nav-vault"]', isAdmin ? "/intranet/cofre" : "/intranet"),
      step("vault-page", "Credenciais protegidas", "Pesquise, organize e altere somente os registros que sua conta pode acessar.", '[data-tour="page-content"]', isAdmin ? "/intranet/cofre" : "/intranet"),
    ],
  ));

  if (can("patrimonio.read")) tours.push(tour(
    "patrimonio",
    "Patrimônio — guia completo",
    "Cadastro patrimonial, etiquetas, valores, garantia, notas fiscais e relatórios.",
    "5 min",
    can("patrimonio.write") ? "Sua conta pode cadastrar, editar e excluir itens de patrimônio no escopo autorizado." : "Sua conta pode consultar o patrimônio, sem cadastrar ou alterar itens.",
    [
      "Patrimônio controla bens físicos e administrativos; Ativos controla computadores e agentes. Um item patrimonial pode ser vinculado a um ativo técnico.",
      "Cada item pode guardar etiqueta, categoria, foto, fabricante, modelo, série, localização, responsável e observações.",
      "Aquisição, vida útil e valor alimentam o cálculo de depreciação e valor atual.",
      "A validade de garantia gera indicadores de itens cobertos, vencendo ou vencidos.",
      "A Nota Fiscal pode ser anexada ao cadastro e consultada na aba do item.",
      "Gerar etiqueta reserva uma identificação por empresa; depois ela pode ser impressa e aplicada ao equipamento.",
      "Os cartões de resumo também funcionam como filtros rápidos. Clique novamente para remover o filtro.",
      "Relatórios PDF possuem versão resumida ou completa; CSV facilita conferências e tratamento em planilha.",
    ],
    [
      step("patrimonio-nav", "Inventário de Patrimônio", "Abra esta área para controlar bens, documentos e valores separados por empresa.", '[data-tour="nav-patrimonio"]', "/intranet/patrimonio"),
      step("patrimonio-actions", "Cadastrar, etiquetar e exportar", can("patrimonio.write") ? "Use Novo item para cadastrar, Gerar etiqueta para reservar identificações e Baixar Relatório para PDF ou CSV." : "Use Baixar Relatório para exportar os itens visíveis. Ações de cadastro ficam ocultas sem permissão de escrita.", '[data-tour="patrimonio-actions"]', "/intranet/patrimonio"),
      step("patrimonio-summary", "Indicadores financeiros e de garantia", "Acompanhe quantidade, aquisição, valor depreciado e garantias. Clique em um indicador para filtrar a lista.", '[data-tour="patrimonio-summary"]', "/intranet/patrimonio"),
      step("patrimonio-filters", "Localize qualquer item", "Pesquise por nome, etiqueta, série ou local e combine empresa, categoria e status.", '[data-tour="patrimonio-filters"]', "/intranet/patrimonio"),
      step("patrimonio-list", "Ficha completa do bem", "Abra um cartão para ver detalhes, depreciação, garantia, nota fiscal, etiqueta e vínculo com ativo técnico.", '[data-tour="patrimonio-list"]', "/intranet/patrimonio"),
    ],
  ));

  if (can("agenda.read")) tours.push(tour(
    "agenda",
    "Agenda, quadros e calendários",
    "Cartões, anexos, recorrência, feriados e sincronização.",
    "4 min",
    can("agenda.write") ? "Sua conta pode organizar e editar a agenda; atribuições dependem da permissão específica." : "Sua conta possui apenas visualização da agenda.",
    [
      "Alterne entre Quadro, Calendário e Lista sem duplicar compromissos.",
      "Cartões possuem colunas, responsáveis, clientes, datas, recorrência anual e anexos.",
      "Cartões podem ser movidos entre colunas e quadros, arquivados, restaurados ou convertidos em chamados.",
      "Chamados também podem ser transformados em cartões para planejamento.",
      "Outlook e Google podem ter várias contas sincronizadas e cores de identificação diferentes.",
      "Filtros separam Sentix, Outlook, Google, feriados, clientes e técnicos.",
      "O ícone da agenda avisa compromissos nas próximas 24 horas e sinaliza conflitos com feriados.",
    ],
    [
      step("agenda-nav", "Agenda e lembretes", "O contador no ícone sinaliza os compromissos das próximas 24 horas.", '[data-tour="nav-agenda"]', "/intranet/agenda"),
      step("agenda-page", "Uma agenda integrada", "Use as visões, filtros e sincronizações para organizar o trabalho em um único calendário.", '[data-tour="page-content"]', "/intranet/agenda"),
    ],
  ));

  if (can("clients.read") || can("documents.read")) tours.push(tour(
    "companies",
    "Empresas, clientes e documentos",
    "Cadastros, compartilhamentos, documentos e escopo por empresa.",
    "3 min",
    can("clients.write") ? "Sua conta pode administrar empresas e seus dados." : "Sua conta consulta apenas empresas e documentos liberados.",
    [
      "O cadastro da empresa define contrato, atendimento avulso ou ambos.",
      "Usuários e gestores devem ser vinculados à empresa correta para manter o isolamento dos dados.",
      "Documentos, notas, ativos, patrimônio, chamados e credenciais seguem o escopo da empresa.",
      "Envio ou exclusão de documentos exige documents.write; leitura exige documents.read.",
    ],
    [
      step("companies-menu", "Menu Gerenciar", "Acesse Empresas e Compartilhar conforme as permissões da conta.", '[data-tour="nav-manage"]'),
      step("companies-page", "Cadastro e informações", "Revise vínculos e permissões antes de compartilhar qualquer dado da empresa.", '[data-tour="page-content"]', can("clients.read") ? "/intranet/empresas" : "/intranet"),
    ],
  ));

  if (can("users.read")) tours.push(tour(
    "users-access",
    "Usuários, perfis e acessos",
    "Convites, bloqueio, empresas e permissões personalizadas.",
    "4 min",
    can("users.write") ? "Sua conta pode visualizar e administrar usuários." : "Sua conta pode apenas consultar usuários.",
    [
      "Administrador tem acesso global e não perde permissões por personalização.",
      "Gestor acompanha os chamados da empresa e os módulos liberados.",
      "Técnico atua nos recursos e empresas autorizados.",
      "Usuário comum vê seus próprios chamados e dados compartilhados diretamente.",
      "Permissões personalizadas substituem pontualmente o padrão do perfil.",
      "Bloquear uma conta impede o acesso; não exclui o histórico do usuário.",
      "A área Compartilhar separa novos usuários sem empresa daqueles já vinculados.",
    ],
    [
      step("users-menu", "Administração de acesso", "Abra Gerenciar para acessar Usuários e Compartilhar.", '[data-tour="nav-manage"]'),
      step("users-page", "Perfis e permissões", "Filtre por nome, e-mail, empresa ou perfil e revise o escopo antes de salvar.", '[data-tour="page-content"]', "/intranet/usuarios"),
    ],
  ));

  if (can("agent.use")) tours.push(tour(
    "assistant",
    "Assistente e agente remoto",
    "Comandos, suporte e acompanhamento operacional.",
    "2 min",
    "O uso do agente remoto é restrito a contas autorizadas e deve respeitar o escopo da empresa.",
    [
      "Use comandos remotos somente em equipamentos autorizados.",
      "Confirme hostname, empresa e usuário antes de executar uma ação.",
      "Ações críticas precisam de confirmação e ficam registradas para auditoria.",
    ],
    [
      step("assistant-menu", "Assistente", "Acesse pelo menu Gerenciar quando a permissão estiver ativa.", '[data-tour="nav-manage"]'),
      step("assistant-page", "Operação responsável", "Revise o alvo e o impacto de cada ação antes de confirmar.", '[data-tour="page-content"]', "/intranet/assistente"),
    ],
  ));

  if (can("divulgacao.read")) tours.push(tour(
    "divulgacao",
    "Divulgação",
    "Materiais e comunicações para clientes.",
    "2 min",
    can("divulgacao.write") ? "Sua conta pode visualizar e gerenciar conteúdos de divulgação." : "Sua conta possui somente leitura dos conteúdos.",
    ["Organize materiais por finalidade e público.", "Revise destinatários e conteúdo antes de publicar ou compartilhar."],
    [
      step("divulgacao-menu", "Divulgação", "Acesse o módulo pelo menu Gerenciar.", '[data-tour="nav-manage"]'),
      step("divulgacao-page", "Conteúdo", "Use apenas informações aprovadas e adequadas ao público selecionado.", '[data-tour="page-content"]', "/intranet/divulgacao"),
    ],
  ));

  tours.push(tour(
    "notifications-account",
    "Notificações, perfil e suporte",
    "Sininho, tema, senha, push, feedback e ajuda.",
    "2 min",
    "As preferências são individuais; notificações continuam obedecendo ao perfil e à empresa.",
    [
      "O sininho mostra mensagens, alertas e alterações destinadas à sua conta.",
      "Marcar como lida encerra o destaque daquele aviso sem excluir o evento original.",
      "No avatar ficam tema, push, alteração de senha, feedback, acesso ao site e saída.",
      "Use Ajuda e Tutoriais a qualquer momento para pesquisar um recurso ou reiniciar um passo a passo.",
    ],
    [
      step("profile-notifications", "Central de notificações", "Abra o sininho e marque como lidos os avisos já tratados.", '[data-tour="notifications"]'),
      step("profile-menu", "Preferências da conta", "Abra o avatar para gerenciar preferências e acessar novamente este guia.", '[data-tour="user-menu"]'),
      step("profile-help", "Ajuda sempre disponível", "Este botão abre o guia completo e os tutoriais específicos do seu perfil.", '[data-tour="tutorial-button"]'),
    ],
  ));

  if (isAdmin) tours.push(tour(
    "administration",
    "Administração e modo demonstração",
    "Visão global, isolamento, auditoria e apresentação segura.",
    "3 min",
    "Recurso exclusivo do administrador.",
    [
      "O administrador recebe alertas globais e administra empresas, usuários e permissões.",
      "Modo Demonstração usa registros fictícios marcados e separados da produção.",
      "Nunca use dados reais para montar uma demonstração comercial.",
      "Antes de sair do modo demo, confirme que todas as ações pendentes foram concluídas.",
      "Alterações críticas devem ser registradas e revisadas nos históricos disponíveis.",
    ],
    [
      step("manage", "Menu Gerenciar", "Cadastre empresas, compartilhe acessos e administre usuários e recursos.", '[data-tour="nav-manage"]'),
      step("demo", "Modo Demonstração", isDemoMode ? "O modo demo está ativo e mantém dados fictícios separados da produção." : "Ative para apresentar o SENTIX sem expor dados de clientes.", '[data-tour="demo-mode"]'),
      step("notifications-admin", "Alertas globais", "Somente administradores recebem os alertas automáticos globais da operação.", '[data-tour="notifications"]'),
    ],
  ));

  return tours;
}
