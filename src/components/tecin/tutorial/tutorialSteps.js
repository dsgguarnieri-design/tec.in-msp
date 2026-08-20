import { hasPermission } from "@/utils/permissions";

const ROLE_LABELS = {
  admin: "Administrador",
  gestor: "Gestor",
  tecnico: "Técnico",
  user: "Usuário",
};

const step = (id, title, description, selector, route, options = {}) => ({ id, title, description, selector, route, ...options });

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
  if (!isAdmin && can("tickets.read")) {
    overviewSteps.push(step("overview-company", "Acesse sua empresa", "Clique na empresa vinculada para entrar nos chamados, documentos e demais recursos compartilhados.", '[data-tour="client-access"]', "/intranet"));
    overviewSteps.push(step("overview-tickets", "Sua central de chamados", "O tour abriu a empresa automaticamente. Aqui você abre chamados, consulta respostas e acompanha o atendimento.", '[data-tour="tickets-panel"]', "/intranet", { action: { type: "click", selector: '[data-tour="client-access"]', delay: 350 } }));
    overviewSteps.push(step("overview-whatsapp", "Atendimento também pelo WhatsApp", "O Agente de IA permite abrir, fechar e consultar chamados usando o mesmo e-mail do seu cadastro.", '[data-tour="tickets-whatsapp"]'));
    overviewSteps.push(step("overview-new-ticket", "Novo Chamado", "Use este botão quando preferir registrar o problema diretamente pelo painel.", '[data-tour="tickets-new"]'));
  }
  if (can("vault.read")) {
    overviewSteps.push(step("vault", isAdmin ? "Cofre" : "Meu Cofre", "Credenciais são exibidas somente após desbloqueio e conforme o compartilhamento permitido.", '[data-tour="nav-vault"]', isAdmin ? "/intranet/cofre" : "/intranet"));
    if (!isAdmin) overviewSteps.push(step("overview-vault-dialog", "Desbloqueio do cofre", "A janela foi aberta automaticamente. Informe sua senha de descriptografia; ela é diferente da senha de login.", '[data-tour="vault-dialog"]', "/intranet", { action: { type: "click", selector: '[data-tour="nav-vault"]', delay: 250 } }));
  }
  if (can("patrimonio.read")) overviewSteps.push(step("patrimonio", "Patrimônio", "Controle itens físicos, etiquetas, responsáveis, valores, garantia e documentos.", '[data-tour="nav-patrimonio"]', "/intranet/patrimonio"));
  if (can("sustainability.read")) overviewSteps.push(step("sustainability", "TI Verde", "Acompanhe vida útil, manutenção, suporte remoto, reuso e descarte apenas das empresas autorizadas para sua conta.", '[data-tour="nav-sustainability"]', "/intranet/sustentabilidade"));
  if (can("agenda.read")) overviewSteps.push(step("agenda", "Agenda", "Organize quadros e compromissos e sincronize calendários externos.", '[data-tour="nav-agenda"]', "/intranet/agenda"));
  overviewSteps.push(step("notifications", "Notificações", "O sininho reúne apenas os avisos destinados à sua conta e ao seu escopo de empresas.", '[data-tour="notifications"]', undefined, !isAdmin && can("vault.read") ? { action: { type: "key", key: "Escape" } } : {}));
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

  const ticketTourSteps = isAdmin ? [
    step("tickets-dashboard", "Fila de atendimentos", "A fila mostra os chamados de todas as empresas, com prioridade, tipo, posição e tempo de atendimento.", '[data-tour="nav-dashboard"]', "/intranet"),
    step("tickets-content", "Abra e acompanhe o chamado", "Clique em um chamado para conversar, anexar arquivos, consultar histórico e checklist e acompanhar o status.", '[data-tour="page-content"]', "/intranet"),
    step("tickets-notifications", "Avisos do atendimento", "Novas mensagens, mudanças e lembretes aparecem na central de notificações.", '[data-tour="notifications"]'),
  ] : [
    step("tickets-company-list", "Primeiro, escolha sua empresa", "No painel, localize a empresa vinculada à sua conta. É dentro dela que ficam seus chamados e documentos.", '[data-tour="client-directory"]', "/intranet"),
    step("tickets-company-open", "Entre na empresa", "Clique no cartão da empresa para abrir a área de atendimento.", '[data-tour="client-access"]', "/intranet"),
    step("tickets-panel", "Central de chamados", "Esta é a área onde você abre, pesquisa, acompanha e responde seus chamados. O tour abriu sua empresa automaticamente.", '[data-tour="tickets-panel"]', "/intranet", { action: { type: "click", selector: '[data-tour="client-access"]', delay: 350 } }),
    step("tickets-whatsapp", "Agente de IA pelo WhatsApp", "Clique em Agente de IA para conectar o atendimento no WhatsApp. Por lá você pode abrir chamado com anexos, consultar o status, fechar chamados e falar sobre outros assuntos. Use o mesmo e-mail cadastrado no SENTIX.", '[data-tour="tickets-whatsapp"]'),
    step("tickets-new", "Abrir pelo painel", "Para abrir pelo site, clique em Novo Chamado. No próximo passo, o formulário será aberto automaticamente para você conhecer cada campo.", '[data-tour="tickets-new"]'),
    step("ticket-form", "Formulário do chamado", "Informe o problema com clareza. O tour apenas demonstra os campos e nunca envia um chamado sozinho.", '[data-tour="ticket-form"]', undefined, { action: { type: "click", selector: '[data-tour="tickets-new"]', delay: 250 } }),
    step("ticket-classification", "Categoria e prioridade", "Escolha a categoria mais próxima do problema. Use Crítica somente quando a operação estiver parada; Alta para impacto significativo; Média para impacto moderado; Baixa quando não houver urgência.", '[data-tour="ticket-form-classification"]'),
    step("ticket-machine", "Vincule a máquina", "Se o problema estiver em um computador ou servidor listado, selecione a máquina. Isso entrega ao suporte os dados técnicos corretos e agiliza o diagnóstico.", '[data-tour="ticket-form-machine"]'),
    step("ticket-subject", "Escreva um assunto direto", "Resuma em uma frase, por exemplo: “Outlook não abre” ou “Sem acesso à pasta Financeiro”.", '[data-tour="ticket-form-subject"]'),
    step("ticket-description", "Descreva o que aconteceu", "Explique o erro, quando começou, quem foi afetado e o que já tentou fazer. Quanto mais objetivo, mais rápido será o atendimento.", '[data-tour="ticket-form-description"]'),
    step("ticket-attachments", "Adicione evidências", "Anexe prints, fotos, vídeos ou documentos que ajudem a identificar o erro. Não envie senhas ou informações confidenciais.", '[data-tour="ticket-form-attachments"]'),
    step("ticket-submit", "Revise e abra o chamado", "Depois de preencher os campos obrigatórios, clique em Abrir Chamado. O SENTIX mostrará o número do ticket para acompanhamento.", '[data-tour="ticket-form-submit"]'),
    step("tickets-navigation", "Abertos, resolvidos e pesquisa", "Use as abas para separar chamados em andamento dos finalizados. A busca encontra por número, assunto, descrição ou categoria.", '[data-tour="tickets-navigation"]', undefined, { action: { type: "click", selector: '[data-tour="ticket-form-close"]', delay: 200 } }),
    step("tickets-list", "Abra a conversa", "Clique em qualquer chamado para ler as respostas, enviar nova mensagem, anexar arquivos e acompanhar mudanças. O indicador numérico mostra mensagens ainda não lidas.", '[data-tour="tickets-list"]'),
    step("tickets-notifications", "Acompanhe os avisos", "O sininho informa respostas e alterações dos seus próprios chamados. Um usuário comum não recebe avisos de outros usuários.", '[data-tour="notifications"]'),
  ];

  if (can("tickets.read")) tours.push(tour(
    "tickets",
    "Chamados e atendimento",
    "Abertura, fila, mensagens, histórico, SLA e conclusão.",
    isAdmin ? "4 min" : "8 min",
    isAdmin ? "Admin vê e administra todos os chamados." : user?.role === "gestor" ? "Gestor vê os chamados da própria empresa." : "Usuário comum vê somente os próprios chamados; técnico vê apenas o escopo autorizado.",
    [
      "Abra um chamado com categoria, prioridade, descrição, anexos e máquina vinculada quando disponível.",
      "A conversa registra mensagens, anexos, notas internas da equipe, checklist e histórico de alterações.",
      "Atendimentos podem ser locais ou remotos; o cronômetro registra o tempo de suporte.",
      "Chamados automáticos são criados por alertas operacionais e não entram no SLA convencional.",
      "Ao concluir, o cliente pode fechar e avaliar; a avaliação é opcional.",
      "Notificações e mensagens respeitam o mesmo isolamento do chamado.",
    ],
    ticketTourSteps,
  ));

  if (!isAdmin && can("tickets.write")) tours.push(tour(
    "whatsapp-agent",
    "Agente de IA no WhatsApp",
    "Abra, consulte e feche chamados sem entrar no painel.",
    "3 min",
    "O agente confirma o e-mail cadastrado e mostra somente os chamados vinculados à sua conta.",
    [
      "Use o mesmo e-mail do cadastro no SENTIX para validar sua identidade e localizar a empresa.",
      "Opção 1 abre chamado e aceita fotos, vídeos e documentos enviados na conversa.",
      "Opção 2 permite escolher e fechar um chamado em andamento.",
      "Opção 3 consulta status, prioridade, categoria, técnico e tipo de atendimento.",
      "O agente sempre mostra um resumo e pede confirmação antes de abrir o chamado.",
      "A conversa expira após período de inatividade; basta iniciar novamente quando precisar.",
    ],
    [
      step("whatsapp-company", "Acesse sua empresa", "No painel, clique na empresa vinculada para abrir a central de atendimento.", '[data-tour="client-access"]', "/intranet"),
      step("whatsapp-panel", "Central de atendimento", "O tour abriu sua empresa automaticamente. O botão verde fica ao lado de Novo Chamado.", '[data-tour="tickets-panel"]', "/intranet", { action: { type: "click", selector: '[data-tour="client-access"]', delay: 350 } }),
      step("whatsapp-button", "Conectar ao WhatsApp", "Clique em Agente de IA, salve o contato e escolha no menu: abrir chamado, fechar chamado, consultar status, outros assuntos ou encerrar.", '[data-tour="tickets-whatsapp"]'),
    ],
  ));

  if (!isAdmin && can("tickets.read")) tours.push(tour(
    "ticket-conversation-guide",
    "Acompanhar e responder um chamado",
    "Conversa, mensagens, anexos, status, fechamento e reabertura.",
    "4 min",
    "O usuário comum abre somente os próprios chamados; o gestor pode acompanhar os chamados da empresa.",
    [
      "Escolha Abertos para atendimentos em andamento ou Resolvidos para consultar o histórico.",
      "O número azul no cartão indica quantas mensagens ainda não foram lidas.",
      "Dentro do chamado, o cabeçalho mostra número, status, categoria, prioridade e tipo de atendimento.",
      "A conversa aceita texto, imagens, vídeos e documentos; Enter envia e Shift+Enter cria nova linha.",
      "Serviço Concluído significa que a equipe terminou e aguarda sua confirmação.",
      "Resolver ou Fechar encerra o atendimento; a avaliação é opcional.",
      "Se o problema voltar, abra o chamado resolvido e use Reabrir Chamado.",
    ],
    [
      step("conversation-company", "Entre na empresa", "Clique na empresa vinculada à sua conta.", '[data-tour="client-access"]', "/intranet"),
      step("conversation-panel", "Localize o chamado", "O tour abriu a central automaticamente. Use as abas e a busca para encontrar o ticket.", '[data-tour="tickets-panel"]', "/intranet", { action: { type: "click", selector: '[data-tour="client-access"]', delay: 350 } }),
      step("conversation-ticket", "Clique no chamado", "Abra um cartão da lista para consultar a conversa. Esta etapa precisa de pelo menos um chamado existente.", '[data-tour="ticket-open"]'),
      step("conversation-open", "Detalhes do atendimento", "O tour abriu o primeiro chamado visível apenas para demonstrar a tela; nenhuma informação foi alterada.", '[data-tour="ticket-conversation"]', undefined, { action: { type: "click", selector: '[data-tour="ticket-open"]', delay: 250 } }),
      step("conversation-status", "Status e ações", "Aqui aparecem as ações disponíveis para o estado atual: resolver, fechar, confirmar conclusão ou reabrir.", '[data-tour="ticket-status-actions"]'),
      step("conversation-messages", "Leia todo o histórico", "Role esta área para ver a descrição inicial, respostas, anexos e informações da máquina vinculada.", '[data-tour="ticket-messages"]'),
      step("conversation-reply", "Responda ao suporte", "Digite a mensagem, use o clipe para anexar arquivos e clique na seta para enviar. Chamados fechados precisam ser reabertos antes de receber novas mensagens.", '[data-tour="ticket-reply"]'),
      step("conversation-close", "Volte para a lista", "Use o X para fechar a conversa e retornar à lista sem alterar o chamado.", '[data-tour="ticket-conversation-close"]'),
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
    isAdmin ? [
      step("vault-nav", "Cofre administrativo", "Clique no Cofre para abrir a área administrativa de credenciais.", '[data-tour="nav-vault"]', "/intranet/cofre"),
      step("vault-page", "Credenciais protegidas", "Depois de desbloquear, pesquise e altere somente os registros necessários. O acesso fica registrado.", '[data-tour="page-content"]', "/intranet/cofre"),
    ] : [
      step("vault-nav", "Abra o Meu Cofre", "Este botão abre seu cofre pessoal sem sair do painel. No próximo passo, a janela será aberta automaticamente.", '[data-tour="nav-vault"]', "/intranet"),
      step("vault-dialog", "Janela do Meu Cofre", "O cofre possui uma senha de descriptografia própria, diferente da senha usada para entrar no SENTIX.", '[data-tour="vault-dialog"]', "/intranet", { action: { type: "click", selector: '[data-tour="nav-vault"]', delay: 250 } }),
      step("vault-gate", "Informe a senha do cofre", "No primeiro acesso, crie uma senha diferente da senha de login. Nos próximos acessos, digite a senha definida para descriptografar suas credenciais.", '[data-tour="vault-gate"]'),
      step("vault-unlock", "Desbloquear com segurança", "Clique em Desbloquear depois de informar a senha. O tour não preenche, copia nem visualiza nenhuma credencial.", '[data-tour="vault-unlock"]'),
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

  const guidedStepsByTour = {
    assets: [
      step("assets-header", "Gestão de Ativos", "Este cabeçalho reúne o nome do módulo e as ações administrativas disponíveis para o seu perfil.", '[data-tour="assets-header"]', "/intranet/ativos"),
      step("assets-summary", "Resumo do parque", "Confira total, equipamentos online, agentes instalados, garantias e máquinas virtuais.", '[data-tour="assets-summary"]'),
      step("assets-filters", "Pesquisa e filtros", "Localize por hostname, IP, sistema, empresa, tipo, status e virtualização. Os botões de agente e antivírus também ficam nesta faixa quando autorizados.", '[data-tour="assets-filters"]'),
      step("assets-table", "Lista de ativos", "Cada linha mostra identificação, empresa, sistema, IP, versão do agente, status real e última comunicação. Clique em uma linha para abrir todos os detalhes e comandos.", '[data-tour="assets-table"]'),
      ...(can("assets.write") ? [
        step("assets-patches", "Políticas de patches", "Crie janelas de manutenção, pilotos e implantação gradual das atualizações.", '[data-tour="assets-patches"]'),
        step("assets-new", "Cadastro manual", "Use Novo Ativo somente quando o equipamento ainda não tiver sido registrado automaticamente pelo agente.", '[data-tour="assets-new"]'),
      ] : []),
      step("assets-report", "Relatórios", "Exporte PDF ou CSV respeitando os filtros que estiverem aplicados.", '[data-tour="assets-report"]'),
    ],
    monitoring: [
      step("monitoring-header", "Atividades e acessos", "Atualize os dados manualmente e confira quando a visão operacional foi renovada.", '[data-tour="monitoring-header"]', "/intranet/monitoramento"),
      ...(isAdmin ? [step("monitoring-automation", "Automação de alertas", "Configure as condições que podem gerar alertas e chamados automáticos. A barra inicia recolhida para não ocupar a tela.", '[data-tour="monitoring-automation"]')] : []),
      step("monitoring-filters", "Período e ativo", "Escolha o período, pesquise uma máquina e limpe os filtros antes de iniciar outra análise.", '[data-tour="monitoring-filters"]'),
      step("monitoring-summary", "Indicadores operacionais", "Veja sessões, atividades, tempo, usuários, capturas, agentes desatualizados, tarefas pendentes e falhas remotas.", '[data-tour="monitoring-summary"]'),
      step("monitoring-charts", "Aplicativos e sites", "Os gráficos mostram onde houve mais atividade no período e ajudam a identificar comportamento fora do padrão.", '[data-tour="monitoring-charts"]'),
      step("monitoring-sessions", "Sessões e capturas", "Consulte usuários, horários e capturas de tela. Administradores autorizados também podem apagar capturas.", '[data-tour="monitoring-sessions-captures"]'),
    ],
    backup: [
      step("backup-header", "Sentix Vault", "O cabeçalho identifica o painel de backup e oferece a exportação do histórico em CSV.", '[data-tour="backup-header"]', "/intranet/backup"),
      step("backup-summary", "Situação dos backups", "Confira conexões, jobs, execuções e alertas antes de navegar pelos detalhes.", '[data-tour="backup-summary"]'),
      step("backup-tabs", "Áreas do backup", "Use Storage, Jobs, SaaS, Auditoria, Histórico, SLA e Parceiros. Cada aba trata uma parte diferente da continuidade.", '[data-tour="backup-tabs"]'),
      step("backup-content", "Storage e configurações", "Aqui aparecem as conexões e ações permitidas. Troque de aba para jobs, fontes SaaS, auditoria e histórico.", '[data-tour="backup-content"]'),
      step("backup-export", "Exportar evidências", "Baixe o histórico visível para conferência, auditoria ou envio ao cliente.", '[data-tour="backup-export"]'),
    ],
    security: [
      step("security-header", "Centro de Segurança", "Esta área consolida a proteção dos endpoints e os eventos que exigem atenção.", '[data-tour="security-header"]', "/intranet/seguranca"),
      step("security-protection", "Proteção dos endpoints", "Confira status do antivírus, atualização e postura de cada equipamento.", '[data-tour="security-protection"]'),
      step("security-incidents", "Incidentes", "Investigue ocorrências, severidade, ativo afetado e ações registradas antes de responder.", '[data-tour="security-incidents"]'),
      step("security-blocklist", "Bloqueios", "Consulte e mantenha os bloqueios liberados para o seu perfil sem misturar empresas.", '[data-tour="security-blocklist"]'),
    ],
    agenda: [
      step("agenda-header", "Agenda Administrativa", "A agenda centraliza cartões, chamados e compromissos externos em uma única área.", '[data-tour="agenda-header"]', "/intranet/agenda"),
      step("agenda-controls", "Visões e ações", "Alterne entre Quadro, Calendário e Lista. Nesta faixa também ficam Novo Compromisso, Feriados e Sincronização.", '[data-tour="agenda-controls"]'),
      step("agenda-workspace", "Quadros e calendário", "Crie cartões, mova entre colunas e quadros, anexe arquivos, defina responsáveis, recorrência e datas.", '[data-tour="agenda-workspace"]'),
      step("agenda-sync", "Outlook e Google", "Abra Sincronização para adicionar várias contas e identificar cada origem por nome e cor.", '[data-tour="agenda-controls"] button:last-child'),
      step("agenda-connections", "Contas conectadas", "Sincronize, renomeie ou desconecte cada calendário. O tour abriu esta área sem modificar nenhuma conta.", '[data-tour="agenda-connections"]', undefined, { action: { type: "click", selector: '[data-tour="agenda-controls"] button:last-child', delay: 200 } }),
    ],
    companies: [
      step("companies-header", "Cadastro de empresas", "A empresa é o limite principal de dados, usuários, chamados, ativos, documentos, patrimônio e credenciais.", '[data-tour="companies-header"]', "/intranet/empresas"),
      step("companies-actions", "Paginação e novo cadastro", "Altere a quantidade exibida ou cadastre uma empresa quando sua conta possuir permissão.", '[data-tour="companies-actions"]'),
      step("companies-search", "Busca rápida", "Pesquise por nome, empresa ou e-mail para localizar o cadastro correto.", '[data-tour="companies-search"]'),
      step("companies-list", "Empresas cadastradas", "Abra a empresa para revisar dados e use editar ou excluir somente quando necessário.", '[data-tour="companies-list"]'),
      ...(can("users.read") ? [
        step("sharing-page", "Compartilhar empresas", "Em Compartilhar, escolha um usuário e defina exatamente quais empresas ele poderá acessar.", '[data-tour="sharing-page"]', "/intranet/compartilhar"),
        step("sharing-user", "Escolha o usuário", "Novos usuários sem empresa ficam separados dos já vinculados para facilitar a configuração.", '[data-tour="sharing-user"]'),
      ] : []),
    ],
    "users-access": [
      step("users-header", "Gerenciar Usuários", "Administre convites, perfis, bloqueios e permissões sem excluir o histórico das contas.", '[data-tour="users-header"]', "/intranet/usuarios"),
      ...(can("users.write") ? [step("users-invite", "Convidar usuário", "Informe e-mail, perfil e empresa. O vínculo selecionado será aplicado após a conclusão do cadastro.", '[data-tour="users-invite"]')] : []),
      step("users-filters", "Filtros de usuários", "Busque por nome ou e-mail e combine perfil e empresa. Use Limpar para remover todos os filtros.", '[data-tour="users-filters"]'),
      step("users-list", "Contas e ações", "Revise perfil e empresas antes de editar permissões, bloquear ou remover uma conta.", '[data-tour="users-list"]'),
    ],
    assistant: [
      step("assistant-header", "Conversas do Assistente", "Acompanhe as conversas iniciadas pelos clientes e os chamados abertos pelo Agente de IA.", '[data-tour="assistant-header"]', "/intranet/assistente"),
      step("assistant-whatsapp", "Conexão com WhatsApp", "Use este botão para abrir a conexão oficial do agente quando precisar configurar ou validar o canal.", '[data-tour="assistant-whatsapp"]'),
      step("assistant-conversations", "Lista de conversas", "Selecione uma conversa pelo cliente, telefone ou atividade mais recente.", '[data-tour="assistant-conversations"]'),
      step("assistant-chat", "Atendimento", "Leia o histórico e responda quando uma conversa estiver selecionada. A mensagem só é enviada ao clicar no botão de envio.", '[data-tour="assistant-chat"]'),
    ],
    divulgacao: [
      step("divulgacao-header", "Divulgação do painel", "Este módulo prepara comunicações sobre o SENTIX para gestores e usuários.", '[data-tour="divulgacao-header"]', "/intranet/divulgacao"),
      step("divulgacao-profile", "Escolha o público", "Alterne entre Gestor e Usuário para adaptar conteúdo, recursos apresentados e guia enviado.", '[data-tour="divulgacao-profile"]'),
      step("divulgacao-layout", "Prévia e envio", "Revise a prévia, selecione a empresa, confira destinatário e remetente e somente então envie o e-mail.", '[data-tour="divulgacao-layout"]'),
    ],
  };

  if (isAdmin) {
    guidedStepsByTour.tickets = [
      step("tickets-panel", "Fila de atendimentos", "Aqui o administrador acompanha os chamados de todas as empresas e o tempo de atendimento.", '[data-tour="tickets-panel"]', "/intranet"),
      step("tickets-new", "Novo chamado", "Abra um chamado manual para a empresa e o usuário corretos. Chamados automáticos são identificados separadamente.", '[data-tour="tickets-new"]'),
      step("tickets-navigation", "Abertos, resolvidos e busca", "Use as abas, pesquisa e filtros para localizar por número, empresa, assunto, categoria ou status.", '[data-tour="tickets-navigation"]'),
      step("tickets-list", "Fila e cronômetro", "Cada linha mostra prioridade, empresa, tipo local ou remoto, tempo e ações. Clique no chamado para abrir a conversa.", '[data-tour="tickets-list"]'),
      step("tickets-notifications", "Notificações administrativas", "Respostas, alterações e alertas automáticos chegam ao sininho sem misturar o escopo dos usuários comuns.", '[data-tour="notifications"]'),
    ];
    guidedStepsByTour.vault = [
      step("vault-admin-header", "Cofre administrativo", "Selecione empresa e usuário para administrar somente as credenciais destinadas àquela conta.", '[data-tour="vault-admin-header"]', "/intranet/cofre"),
      step("vault-admin-actions", "Bloqueio e senha", "Bloqueie o cofre imediatamente ou altere a senha de descriptografia após validar a senha atual.", '[data-tour="vault-admin-actions"]'),
      step("vault-admin-companies", "1. Empresa", "Escolha primeiro a empresa. Essa seleção limita usuários e credenciais apresentados nas etapas seguintes.", '[data-tour="vault-admin-companies"]'),
      step("vault-admin-users", "2. Usuário", "Escolha ou adicione o usuário que receberá as credenciais compartilhadas.", '[data-tour="vault-admin-users"]'),
      step("vault-admin-credentials", "3. Credenciais", "Pesquise, filtre, crie, exporte e consulte o histórico das credenciais do usuário selecionado.", '[data-tour="vault-admin-credentials"]'),
    ];
  }

  guidedStepsByTour["notifications-account"] = [
    step("profile-notifications", "Central de notificações", "Clique no sininho para ler avisos direcionados à sua conta. O contador mostra somente os itens ainda não lidos.", '[data-tour="notifications"]', "/intranet"),
    step("profile-menu", "Abra o menu da conta", "O tour abriu o avatar automaticamente para mostrar todas as preferências disponíveis.", '[data-tour="account-menu-options"]', undefined, { action: { type: "click", selector: '[data-tour="user-menu"]', delay: 200 } }),
    ...(isAdmin ? [step("profile-push", "Notificações push", "Ative ou confira o push deste navegador. A ativação depende da permissão concedida pelo usuário.", '[data-tour="account-push"]')] : []),
    step("profile-theme", "Tema do painel", "Alterne somente a aparência da intranet SENTIX, sem mudar o tema do site público.", '[data-tour="account-theme"]'),
    step("profile-feedback", "Enviar feedback", "Use este item para relatar problema ou sugestão diretamente para a equipe responsável.", '[data-tour="account-feedback"]'),
    step("profile-password", "Alterar senha", "Troque a senha de acesso ao painel. A senha do cofre de descriptografia continua independente.", '[data-tour="account-password"]'),
    step("profile-site", "Voltar ao site", "Este atalho abre a página pública da TEC.IN MSP.", '[data-tour="account-site"]'),
    step("profile-help", "Ajuda e tutoriais", "O botão de ajuda permanece ao lado do avatar e permite pesquisar guias ou reiniciar qualquer tour.", '[data-tour="tutorial-button"]'),
  ];

  if (isAdmin) guidedStepsByTour.administration = [
    step("manage-menu", "Menu Gerenciar", "O tour abriu o menu para apresentar os cadastros e ferramentas administrativas disponíveis.", '[data-tour="manage-menu-options"]', "/intranet", { action: { type: "click", selector: '[data-tour="nav-manage"]', delay: 200 } }),
    step("manage-companies", "Empresas", "Cadastre empresas e defina o escopo que separa usuários, ativos, chamados, documentos e credenciais.", '[data-tour="manage-companies"]'),
    step("manage-sharing", "Compartilhar", "Vincule usuários às empresas corretas para impedir acesso cruzado entre clientes.", '[data-tour="manage-sharing"]'),
    step("manage-assistant", "Assistente", "Acompanhe conversas e chamados iniciados pelo Agente de IA no WhatsApp.", '[data-tour="manage-assistant"]'),
    step("manage-users", "Usuários", "Convide, filtre, edite permissões e bloqueie contas mantendo o histórico.", '[data-tour="manage-users"]'),
    step("demo", "Modo Demonstração", isDemoMode ? "O modo demo está ativo e exibe somente registros fictícios isolados da produção." : "Ative para apresentar o SENTIX com dados fictícios sem expor clientes reais.", '[data-tour="demo-mode"]'),
    step("notifications-admin", "Alertas globais", "Somente o administrador recebe alertas operacionais globais e chamados automáticos.", '[data-tour="notifications"]'),
  ];

  return tours.map((item) => guidedStepsByTour[item.id] ? { ...item, steps: guidedStepsByTour[item.id] } : item);
}
