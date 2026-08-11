/**
 * Utilitários para derivar usuários fictícios de demonstração a partir dos
 * clientes demo (campo shared_with). Usado quando o modo demo está ativo e
 * os usuários reais não podem ser carregados via listUsers.
 *
 * Convenção de e-mail para inferir o perfil:
 *   gestor.<nome>@dominio  -> gestor
 *   tecnico.<nome>@dominio -> tecnico
 *   admin.<nome>@dominio   -> admin
 *   <nome>@dominio         -> user
 */

const ROLE_PREFIXES = ["gestor", "tecnico", "admin"];

function roleFromEmail(email) {
  const local = (email.split("@")[0] || "").toLowerCase();
  for (const prefix of ROLE_PREFIXES) {
    if (local.startsWith(prefix + ".")) return prefix;
  }
  return "user";
}

function nameFromEmail(email) {
  const local = (email.split("@")[0] || "").replace(/^(gestor|tecnico|admin)\./i, "");
  const parts = local.split(/[._-]/).filter(Boolean);
  if (parts.length === 0) return email;
  return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
}

/**
 * Constrói uma lista de usuários fictícios a partir dos clientes demo.
 * Cada e-mail único em `shared_with` vira um usuário sintético com nome
 * e perfil derivados do próprio e-mail.
 */
export function buildDemoUsersFromClients(clients) {
  const usersByEmail = new Map();
  for (const client of clients || []) {
    for (const email of client.shared_with || []) {
      if (!usersByEmail.has(email)) {
        usersByEmail.set(email, {
          id: `demo-${email.toLowerCase()}`,
          email,
          full_name: nameFromEmail(email),
          display_name: nameFromEmail(email),
          role: roleFromEmail(email),
          disabled: false,
          created_date: client.created_date,
        });
      }
    }
  }
  return Array.from(usersByEmail.values());
}