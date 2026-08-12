export const CATEGORY_LABELS = {
  computador: "Computador",
  notebook: "Notebook",
  monitor: "Monitor",
  impressora: "Impressora",
  servidor: "Servidor",
  rede: "Rede",
  movel: "Móvel",
  periferico: "Periférico",
  smartphone: "Smartphone",
  tablet: "Tablet",
  outro: "Outro",
};

export const STATUS_LABELS = {
  em_uso: "Em uso",
  estoque: "Estoque",
  manutencao: "Manutenção",
  descartado: "Descartado",
  doado: "Doado",
};

export const STATUS_STYLES = {
  em_uso: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400",
  estoque: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400",
  manutencao: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  descartado: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
  doado: "bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-400",
};

export function formatBRL(value) {
  if (value === null || value === undefined || value === "" || isNaN(Number(value))) return "—";
  return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function computeDepreciation(item) {
  if (!item || !item.purchase_date || !item.purchase_value || !item.useful_life_years || item.useful_life_years <= 0) return null;
  const purchase = new Date(item.purchase_date);
  if (!Number.isFinite(purchase.getTime())) return null;
  const now = new Date();
  const msPerYear = 365.25 * 24 * 3600 * 1000;
  const yearsElapsed = Math.max(0, (now - purchase) / msPerYear);
  const ratio = Math.min(1, yearsElapsed / item.useful_life_years);
  const currentValue = item.purchase_value * (1 - ratio);
  const accumulated = item.purchase_value - currentValue;
  return {
    yearsElapsed,
    currentValue: Math.max(0, currentValue),
    accumulated,
    fullyDepreciated: yearsElapsed >= item.useful_life_years,
    ratio,
  };
}

export function warrantyStatus(item) {
  if (!item || !item.warranty_expiration) return null;
  const exp = new Date(item.warranty_expiration);
  if (!Number.isFinite(exp.getTime())) return null;
  const now = new Date();
  const daysLeft = Math.ceil((exp - now) / (24 * 3600 * 1000));
  let status = "ok";
  if (daysLeft < 0) status = "expired";
  else if (daysLeft < 30) status = "critical";
  else if (daysLeft < 90) status = "warning";
  return { daysLeft, status, expiration: item.warranty_expiration };
}

export const WARRANTY_STYLES = {
  ok: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400",
  warning: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400",
  critical: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  expired: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400",
};

export function warrantyLabel(status) {
  return { ok: "Em garantia", warning: "Garantia próxima", critical: "Vence em breve", expired: "Garantia vencida" }[status] || "—";
}

export function qrCodeUrl(item) {
  const text = [
    `PATRIMÔNIO: ${item.patrimony_tag || "—"}`,
    `ITEM: ${item.name || "—"}`,
    `FAB: ${item.manufacturer || "—"}`,
    `MODELO: ${item.model || "—"}`,
    `SÉRIE: ${item.serial_number || "—"}`,
    `RESP: ${item.responsible_person || "—"}`,
    `LOCAL: ${item.location || "—"}`,
  ].join("\n");
  return `https://api.qrserver.com/v1/create-qr-code/?size=256x256&margin=8&data=${encodeURIComponent(text)}`;
}