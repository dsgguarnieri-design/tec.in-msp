export const DEFAULT_SLA_MS = 24 * 3600000;

export const SLA_THRESHOLDS = {
  "Crítica": DEFAULT_SLA_MS,
  "Alta": DEFAULT_SLA_MS,
  "Média": DEFAULT_SLA_MS,
  "Baixa": DEFAULT_SLA_MS,
};

export function isAutomaticTicket(ticket) {
  if (!ticket) return false;

  const ticketNumber = String(ticket.ticket_number || "").replace(/^#/, "");
  const subject = String(ticket.subject || "");

  return ticket.source === "agent_alert"
    || Boolean(ticket.alert_rule_key)
    || Boolean(ticket.alert_fingerprint)
    || /^AUTO-/i.test(ticketNumber)
    || /^\[Autom[aá]tico\]/i.test(subject);
}

export function isTicketIncludedInSla(ticket) {
  return Boolean(ticket) && !isAutomaticTicket(ticket);
}

export function isTicketOverSla(ticket, now = Date.now()) {
  if (!isTicketIncludedInSla(ticket)) return false;

  const threshold = SLA_THRESHOLDS[ticket.priority] || DEFAULT_SLA_MS;
  const createdAt = new Date(ticket.created_date).getTime();
  if (!Number.isFinite(createdAt)) return false;

  return (now - createdAt) > threshold;
}
