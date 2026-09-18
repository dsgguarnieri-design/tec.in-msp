export const DEFAULT_SLA_HOURS = 24;
export const DEFAULT_SLA_MS = 24 * 3600000;

export const SLA_HOUR_OPTIONS = [
  { value: 0, label: "Sem SLA" },
  { value: 2, label: "2 horas" },
  { value: 4, label: "4 horas" },
  { value: 6, label: "6 horas" },
  { value: 8, label: "8 horas" },
  { value: 24, label: "24 horas" },
  { value: 48, label: "48 horas" },
];

export const SLA_THRESHOLDS = {
  "Crítica": DEFAULT_SLA_MS,
  "Alta": DEFAULT_SLA_MS,
  "Média": DEFAULT_SLA_MS,
  "Baixa": DEFAULT_SLA_MS,
};

export function getClientSlaMs(client) {
  if (!client) return DEFAULT_SLA_MS;
  const hours = client.sla_hours == null ? DEFAULT_SLA_HOURS : Number(client.sla_hours);
  if (!Number.isFinite(hours) || hours <= 0) return null;
  return hours * 3600000;
}

export function getClientSlaHours(client) {
  if (!client) return DEFAULT_SLA_HOURS;
  const hours = Number(client.sla_hours);
  if (!Number.isFinite(hours) || hours <= 0) return 0;
  return hours;
}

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

// Início da contagem do SLA: data de abertura ou a data agendada, a que for maior
export function getSlaStartMs(ticket) {
  const candidates = [
    new Date(ticket?.created_date).getTime(),
    ticket?.scheduled_date ? new Date(ticket.scheduled_date).getTime() : NaN,
  ].filter((ms) => Number.isFinite(ms));
  if (candidates.length === 0) return NaN;
  return Math.max(...candidates);
}

export function isTicketScheduled(ticket, now = Date.now()) {
  const scheduledAt = ticket?.scheduled_date ? new Date(ticket.scheduled_date).getTime() : NaN;
  return Number.isFinite(scheduledAt) && scheduledAt > now;
}

export function isTicketOverSla(ticket, clientSlaMs = undefined, now = Date.now()) {
  if (!isTicketIncludedInSla(ticket)) return false;
  if (clientSlaMs === null) return false;
  const threshold = clientSlaMs !== undefined ? clientSlaMs : (SLA_THRESHOLDS[ticket.priority] || DEFAULT_SLA_MS);
  const slaStart = getSlaStartMs(ticket);
  if (!Number.isFinite(slaStart)) return false;

  return (now - slaStart) > threshold;
}