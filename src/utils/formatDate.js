/**
 * Formata uma data para o fuso horário America/Sao_Paulo.
 *
 * A API do Base44 retorna datas sem o sufixo 'Z' (ex: "2026-07-11T15:16:25.987000"),
 * fazendo o navegador interpretá-las como hora local. Esta função anexa 'Z' quando
 * necessário para garantir que a data seja tratada como UTC antes da conversão.
 */

function toUTCDate(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr).trim();
  // Se já tem timezone info (Z, +xx:xx, ou -xx:xx no final), usa como está
  if (/[zZ]$/.test(str) || /[+-]\d{2}:\d{2}$/.test(str)) {
    return new Date(str);
  }
  // Caso contrário, anexa 'Z' para tratar como UTC
  return new Date(str + "Z");
}

export function formatDateTime(dateStr) {
  if (!dateStr) return "—";
  const date = toUTCDate(dateStr);
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

export function formatDate(dateStr) {
  if (!dateStr) return "—";
  const date = toUTCDate(dateStr);
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  });
}

export function toUTCTime(dateStr) {
  if (!dateStr) return null;
  return toUTCDate(dateStr).getTime();
}