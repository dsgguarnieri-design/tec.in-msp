const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;


function normalizeTimes(job) {
  const raw = Array.isArray(job.run_at_times) && job.run_at_times.length
    ? job.run_at_times
    : ['02:00'];
  const valid = raw.map(String).filter(time => /^([01]\d|2[0-3]):[0-5]\d$/.test(time));
  return [...new Set(valid)].sort();
}

function normalizeNumbers(value, min, max, fallback) {
  const raw = Array.isArray(value) && value.length ? value : fallback;
  return [...new Set(raw.map(Number).filter(number => Number.isInteger(number) && number >= min && number <= max))].sort((a, b) => a - b);
}

function brtParts(timestamp) {
  const date = new Date(timestamp - BRT_OFFSET_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() };
}

function toUtc(year, month, day, time) {
  const [hour, minute] = time.split(':').map(Number);
  return Date.UTC(year, month, day, hour, minute) + BRT_OFFSET_MS;
}

export function computeNextRun(job, fromMs = Date.now()) {
  // Compatibilidade com jobs antigos; novas configurações usam apenas
  // diário, semanal ou mensal com horários explícitos.
  if (job.schedule === 'hourly') return new Date((Math.floor(fromMs / 3600000) + 1) * 3600000).toISOString();
  if (job.schedule === 'every_6h') {
    const current = brtParts(fromMs);
    for (let offset = 0; offset <= 1; offset += 1) {
      const date = new Date(Date.UTC(current.year, current.month, current.day + offset));
      for (const time of ['00:00', '06:00', '12:00', '18:00']) {
        const candidate = toUtc(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), time);
        if (candidate > fromMs) return new Date(candidate).toISOString();
      }
    }
  }

  const times = normalizeTimes(job);
  const current = brtParts(fromMs);
  if (job.schedule === 'daily') {
    for (let offset = 0; offset <= 1; offset += 1) {
      const date = new Date(Date.UTC(current.year, current.month, current.day + offset));
      for (const time of times) {
        const candidate = toUtc(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), time);
        if (candidate > fromMs) return new Date(candidate).toISOString();
      }
    }
  }
  if (job.schedule === 'weekly') {
    const weekdays = normalizeNumbers(job.days_of_week, 0, 6, [1]);
    for (let offset = 0; offset <= 7; offset += 1) {
      const date = new Date(Date.UTC(current.year, current.month, current.day + offset));
      if (!weekdays.includes(date.getUTCDay())) continue;
      for (const time of times) {
        const candidate = toUtc(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), time);
        if (candidate > fromMs) return new Date(candidate).toISOString();
      }
    }
  }
  if (job.schedule === 'monthly') {
    const monthDays = normalizeNumbers(job.days_of_month, 1, 31, [1]);
    for (let offset = 0; offset <= 12; offset += 1) {
      const first = new Date(Date.UTC(current.year, current.month + offset, 1));
      const year = first.getUTCFullYear();
      const month = first.getUTCMonth();
      const maxDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      for (const day of monthDays) {
        if (day > maxDay) continue;
        for (const time of times) {
          const candidate = toUtc(year, month, day, time);
          if (candidate > fromMs) return new Date(candidate).toISOString();
        }
      }
    }
  }
  return new Date(fromMs + 86400000).toISOString();
}

export function dueSlot(job, now = Date.now()) {
  // Recover today's missed slot; do not replay an entire historical backlog.
  const parts = brtParts(now);
  let cursor = toUtc(parts.year, parts.month, parts.day, '00:00') - 1;
  let latest = null;
  for (let i = 0; i < 1440; i++) {
    const next = Date.parse(computeNextRun(job, cursor));
    if (!Number.isFinite(next) || next > now || next <= cursor) break;
    latest = next; cursor = next;
  }
  const completed = Date.parse(job.last_run_at || '') || 0;
  const created = Date.parse(job.created_date || '') || 0;
  return latest !== null && latest > completed && latest >= created ? new Date(latest).toISOString() : null;
}
