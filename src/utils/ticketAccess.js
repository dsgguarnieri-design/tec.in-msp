export const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

export function canViewTicket(ticket, user, allowedClientIds) {
  if (!ticket || !user) return false;
  if (user.role === "admin") return true;

  if (user.role === "gestor" || user.role === "tecnico") {
    return Boolean(ticket.client_id && allowedClientIds?.has(ticket.client_id));
  }

  const currentEmail = normalizeEmail(user.email);
  return Boolean(
    currentEmail && normalizeEmail(ticket.opened_by_email) === currentEmail
  ) || Boolean(ticket.created_by_id && ticket.created_by_id === user.id);
}

export function filterVisibleTickets(tickets, user, allowedClientIds) {
  return (tickets || []).filter((ticket) => canViewTicket(ticket, user, allowedClientIds));
}
