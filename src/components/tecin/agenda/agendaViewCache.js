const PREFIX = 'sentix-agenda-view-v1:';
const key = (user, demo) => user?.id ? PREFIX + user.id + ':' + user.role + ':' + Boolean(demo) : null;
export function isAgendaLimited(cause) {
  return cause?.response?.status === 429 || /rate limit|too many requests|429/i.test(String(cause?.response?.data?.error || cause?.message || cause));
}
export function readAgendaView(user, demo, storage = globalThis.sessionStorage, now = Date.now()) {
  try {
    const name = key(user, demo);
    const item = name && JSON.parse(storage?.getItem(name) || 'null');
    if (!item || now < item.at || now - item.at >= 300000) return null;
    if (![item.data?.boards, item.data?.columns, item.data?.cards].every(Array.isArray)) return null;
    return item.data;
  } catch { return null; }
}
export function saveAgendaView(user, demo, data, storage = globalThis.sessionStorage, now = Date.now()) {
  try {
    const name = key(user, demo);
    if (name) storage?.setItem(name, JSON.stringify({at: now, data: {boards: data.boards, columns: data.columns, cards: data.cards}}));
  } catch { /* Storage unavailable: the live agenda remains usable. */ }
}
