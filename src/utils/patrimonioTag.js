// Geração automática de etiquetas de patrimônio por empresa.
// Calcula o próximo número sequencial com base nos itens já cadastrados
// (evita nova entidade de contador e funciona sem concorrência relevante).

export function buildTag(prefix, seq, digits) {
  const safeDigits = Math.max(1, Number(digits) || 4);
  return `${prefix || ""}${String(seq).padStart(safeDigits, "0")}`;
}

// Extrai o número sequencial de uma etiqueta existente dado o prefixo configurado.
function parseSeq(tag, prefix) {
  if (!tag) return 0;
  const p = prefix || "";
  if (p && !tag.startsWith(p)) return 0;
  const numStr = tag.slice(p.length);
  const n = parseInt(numStr, 10);
  return Number.isFinite(n) ? n : 0;
}

// Retorna o próximo número sequencial (inteiro) considerando os itens da empresa.
export function nextSequence(items, clientId, prefix, digits) {
  const safeDigits = Math.max(1, Number(digits) || 4);
  const list = (items || []).filter((it) => it.client_id === clientId);
  let max = 0;
  for (const it of list) {
    const seq = parseSeq(it.patrimony_tag, prefix);
    if (seq > max) max = seq;
  }
  return max + 1;
}

// Gera a próxima etiqueta completa já formatada.
export function generateNextTag(items, clientId, prefix, digits) {
  const seq = nextSequence(items, clientId, prefix, digits);
  return buildTag(prefix, seq, digits);
}

// Lista as próximas N etiquetas a partir da sequência atual (para preview).
export function previewNextTags(items, clientId, prefix, digits, count = 3) {
  const start = nextSequence(items, clientId, prefix, digits);
  const safeDigits = Math.max(1, Number(digits) || 4);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(buildTag(prefix, start + i, safeDigits));
  }
  return out;
}