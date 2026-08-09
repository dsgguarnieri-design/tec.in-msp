// Catálogo central de permissões do Sentix IA.
// Fonte da verdade usada pelo front-end, back-end e (futuramente) RLS.
// Cada chave é leitura (.read) ou escrita/ação (.write / .assign / .use).

export const PERMISSION_CATALOG = [
  {
    module: "painel",
    label: "Painel & Navegação",
    permissions: [
      { key: "dashboard.read", label: "Acessar o painel", desc: "Entrar na intranet e ver o dashboard" },
    ],
  },
  {
    module: "assets",
    label: "Ativos",
    permissions: [
      { key: "assets.read", label: "Visualizar ativos" },
      { key: "assets.write", label: "Gerenciar ativos e executar tarefas remotas" },
    ],
  },
  {
    module: "monitoring",
    label: "Monitoramento",
    permissions: [
      { key: "monitoring.read", label: "Visualizar monitoramento" },
    ],
  },
  {
    module: "backup",
    label: "Backup",
    permissions: [
      { key: "backup.read", label: "Visualizar backups" },
      { key: "backup.write", label: "Gerenciar jobs e armazenamento" },
    ],
  },
  {
    module: "security",
    label: "Segurança",
    permissions: [
      { key: "security.read", label: "Visualizar segurança" },
      { key: "security.write", label: "Executar ações de segurança" },
    ],
  },
  {
    module: "clients",
    label: "Empresas",
    permissions: [
      { key: "clients.read", label: "Visualizar empresas" },
      { key: "clients.write", label: "Criar/editar/excluir empresas" },
    ],
  },
  {
    module: "tickets",
    label: "Chamados",
    permissions: [
      { key: "tickets.read", label: "Visualizar chamados" },
      { key: "tickets.write", label: "Criar e responder chamados" },
      { key: "tickets.assign", label: "Atribuir técnico e definir atendimento" },
    ],
  },
  {
    module: "agenda",
    label: "Agenda",
    permissions: [
      { key: "agenda.read", label: "Visualizar agenda" },
      { key: "agenda.write", label: "Criar e editar cartões" },
      { key: "agenda.assign", label: "Atribuir responsável" },
    ],
  },
  {
    module: "vault",
    label: "Cofre",
    permissions: [
      { key: "vault.read", label: "Acessar o cofre" },
      { key: "vault.write", label: "Gerenciar credenciais do cofre" },
    ],
  },
  {
    module: "documents",
    label: "Documentos",
    permissions: [
      { key: "documents.read", label: "Visualizar documentos" },
      { key: "documents.write", label: "Enviar e excluir documentos" },
    ],
  },
  {
    module: "users",
    label: "Usuários",
    permissions: [
      { key: "users.read", label: "Visualizar usuários" },
      { key: "users.write", label: "Convidar, editar e bloquear usuários" },
    ],
  },
  {
    module: "agent",
    label: "Agente Remoto",
    permissions: [
      { key: "agent.use", label: "Usar comandos remotos e chat do agente" },
    ],
  },
  {
    module: "divulgacao",
    label: "Divulgação",
    permissions: [
      { key: "divulgacao.read", label: "Visualizar divulgação" },
      { key: "divulgacao.write", label: "Gerenciar divulgação" },
    ],
  },
];

export const PERMISSION_KEYS = PERMISSION_CATALOG.flatMap((g) =>
  g.permissions.map((p) => p.key)
);

const ALL_TRUE = Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true]));

// Padrão de permissões por perfil. Admin é sempre master (imune a overrides).
export const ROLE_DEFAULTS = {
  admin: { ...ALL_TRUE },
  gestor: {
    "dashboard.read": true,
    "assets.read": true,
    "monitoring.read": true,
    "backup.read": true,
    "security.read": true,
    "clients.read": true,
    "tickets.read": true,
    "tickets.write": true,
    "agenda.read": true,
    "agenda.write": true,
    "vault.read": true,
    "vault.write": true,
    "documents.read": true,
    "documents.write": true,
    "users.read": true,
    "divulgacao.read": true,
  },
  tecnico: {
    "dashboard.read": true,
    "assets.read": true,
    "assets.write": true,
    "monitoring.read": true,
    "backup.read": true,
    "security.read": true,
    "security.write": true,
    "clients.read": true,
    "tickets.read": true,
    "tickets.write": true,
    "tickets.assign": true,
    "agenda.read": true,
    "agenda.write": true,
    "agenda.assign": true,
    "agent.use": true,
    "documents.read": true,
    "vault.read": true,
    "vault.write": true,
  },
  user: {
    "dashboard.read": true,
    "assets.read": true,
    "tickets.read": true,
    "tickets.write": true,
    "vault.read": true,
    "vault.write": true,
    "documents.read": true,
    "agenda.read": true,
  },
};

// Mescla defaults do perfil com overrides explícitos do usuário.
export function getEffectivePermissions(user) {
  if (!user) return {};
  if (user.role === "admin") return { ...ALL_TRUE };
  const defaults = { ...(ROLE_DEFAULTS[user.role] || ROLE_DEFAULTS.user) };
  const overrides = user.permissions || {};
  const result = { ...defaults };
  for (const key of PERMISSION_KEYS) {
    if (key in overrides && typeof overrides[key] === "boolean") {
      result[key] = overrides[key];
    }
  }
  return result;
}

export function hasPermission(user, key) {
  if (!user) return false;
  if (user.role === "admin") return true;
  const effective = getEffectivePermissions(user);
  return Boolean(effective[key]);
}