import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

// Orçamento de execução: cada backup de fonte leva até ~4,5 min; quando o
// tempo desta função acaba, as tarefas restantes continuam vencidas e a
// próxima passada do workflow (a cada 15 min) as despacha.
const RUN_BUDGET_MS = 4 * 60 * 1000;
const BRT_OFFSET_MS = 3 * 60 * 60 * 1000; // Brasília = UTC-3 (sem DST desde 2019)

function normalizeTimes(task) {
  const raw = Array.isArray(task.run_at_times) && task.run_at_times.length
    ? task.run_at_times
    : [task.run_at_time || '02:00'];
  const valid = raw.filter(time => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(time)));
  return [...new Set(valid)].sort();
}

function normalizeNumbers(value, legacyValue, min, max, fallback) {
  const raw = Array.isArray(value) && value.length
    ? value
    : legacyValue !== undefined && legacyValue !== null ? [legacyValue] : fallback;
  return [...new Set(raw.map(Number).filter(number => Number.isInteger(number) && number >= min && number <= max))].sort((a, b) => a - b);
}

function brtDateParts(timestamp) {
  const date = new Date(timestamp - BRT_OFFSET_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth(),
    day: date.getUTCDate(),
    weekday: date.getUTCDay(),
  };
}

function brtSlotToUtc(year, month, day, time) {
  const [hours, minutes] = time.split(':').map(Number);
  return Date.UTC(year, month, day, hours, minutes) + BRT_OFFSET_MS;
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

// Retorna a primeira ocorrência estritamente futura. Rotinas recém-criadas
// nunca executam retroativamente; recebem apenas o próximo slot configurado.
function computeNextRun(task, fromMs = Date.now()) {
  if (task.frequency === 'hourly') {
    return new Date((Math.floor(fromMs / 3600000) + 1) * 3600000).toISOString();
  }
  if (task.frequency === 'every_6h') {
    const brt = brtDateParts(fromMs);
    for (let dayOffset = 0; dayOffset <= 1; dayOffset += 1) {
      const date = new Date(Date.UTC(brt.year, brt.month, brt.day + dayOffset));
      for (const time of ['00:00', '06:00', '12:00', '18:00']) {
        const candidate = brtSlotToUtc(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), time);
        if (candidate > fromMs) return new Date(candidate).toISOString();
      }
    }
  }

  const times = normalizeTimes(task);
  const brt = brtDateParts(fromMs);

  if (task.frequency === 'daily') {
    for (let dayOffset = 0; dayOffset <= 1; dayOffset += 1) {
      const date = new Date(Date.UTC(brt.year, brt.month, brt.day + dayOffset));
      for (const time of times) {
        const candidate = brtSlotToUtc(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), time);
        if (candidate > fromMs) return new Date(candidate).toISOString();
      }
    }
  }

  if (task.frequency === 'weekly') {
    const selectedDays = normalizeNumbers(task.days_of_week, task.day_of_week, 0, 6, [1]);
    for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
      const date = new Date(Date.UTC(brt.year, brt.month, brt.day + dayOffset));
      if (!selectedDays.includes(date.getUTCDay())) continue;
      for (const time of times) {
        const candidate = brtSlotToUtc(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), time);
        if (candidate > fromMs) return new Date(candidate).toISOString();
      }
    }
  }

  if (task.frequency === 'monthly') {
    const selectedDays = normalizeNumbers(task.days_of_month, undefined, 1, 31, [1]);
    for (let monthOffset = 0; monthOffset <= 12; monthOffset += 1) {
      const first = new Date(Date.UTC(brt.year, brt.month + monthOffset, 1));
      const year = first.getUTCFullYear();
      const month = first.getUTCMonth();
      const maxDay = daysInMonth(year, month);
      for (const day of selectedDays) {
        if (day > maxDay) continue;
        for (const time of times) {
          const candidate = brtSlotToUtc(year, month, day, time);
          if (candidate > fromMs) return new Date(candidate).toISOString();
        }
      }
    }
  }

  return new Date(fromMs + 24 * 3600000).toISOString();
}

// Despacha as rotinas de backup SaaS vencidas, invocando o backup da fonte
// correspondente. Rotinas recém-criadas apenas recebem a primeira agenda.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Ação de backup restrita a administradores' }, { status: user ? 403 : 401 });
    }

    const tasks = await base44.asServiceRole.entities.SaaSBackupTask
      .filter({ enabled: true }, 'created_date', 200);
    const now = Date.now();
    const due = tasks.filter(task => !task.next_run_at || Date.parse(task.next_run_at) <= now);

    if (due.length === 0) {
      return Response.json({ success: true, due: 0, dispatched: [] }, { status: 200 });
    }

    const deadline = Date.now() + RUN_BUDGET_MS;
    const dispatched = [];
    const seenSources = new Set();

    for (const task of due) {
      // Cadastro, edição ou reativação: agenda somente um slot futuro.
      if (!task.next_run_at) {
        await base44.asServiceRole.entities.SaaSBackupTask
          .update(task.id, { next_run_at: computeNextRun(task, now) }).catch(() => {});
        continue;
      }
      if (seenSources.has(task.source_id)) continue;
      if (Date.now() > deadline - 60 * 1000) break;

      seenSources.add(task.source_id);
      // Agenda a próxima ocorrência antes de despachar para impedir duplicidade.
      await base44.asServiceRole.entities.SaaSBackupTask
        .update(task.id, { next_run_at: computeNextRun(task, now) }).catch(() => {});

      const dispatchStart = Date.now();
      try {
        // A cópia é sempre um ponto de restauração lógico completo. O dispatcher
        // reaproveita o conteúdo já existente no storage para evitar recópias.
        const response = await base44.functions.invoke('dispatchSaaSBackup', { source_id: task.source_id, backup_mode: 'full' });
        const data = response && response.data ? response.data : response;
        const result = (data?.results || []).find(item => item.source_id === task.source_id);
        const status = !result || result.success !== true ? 'failed' : ((result.has_issues || result.timed_out) ? 'partial' : 'success');
        await base44.asServiceRole.entities.SaaSBackupTask.update(task.id, {
          last_run_at: new Date().toISOString(),
          last_run_status: status
        }).catch(() => {});
        dispatched.push({ task_id: task.id, source_id: task.source_id, status });
      } catch (error) {
        // 524/timeout do gateway: o backup continua executando no servidor.
        // A função de backup registra o desfecho no BackupHistory —
        // aguardamos esse registro por até 2 min em vez de marcar falha.
        const isTimeout = error?.response?.status === 524 || /524|timeout/i.test(String(error?.message || ''));
        let status = 'failed';
        if (isTimeout) {
          const pollEnd = Date.now() + 120 * 1000;
          let resolved = false;
          while (Date.now() < pollEnd) {
            await new Promise(resolve => setTimeout(resolve, 20000));
            const history = await base44.asServiceRole.entities.BackupHistory
              .filter({ backup_job_id: task.source_id }, '-created_date', 1).catch(() => []);
            const latest = history[0];
            if (!latest || Date.parse(latest.started_at) < dispatchStart - 5000) break;
            if (latest.status && latest.status !== 'running') {
              status = latest.status;
              resolved = true;
              break;
            }
          }
          if (!resolved) status = 'partial';
        }
        await base44.asServiceRole.entities.SaaSBackupTask.update(task.id, {
          last_run_at: new Date().toISOString(),
          last_run_status: status
        }).catch(() => {});
        dispatched.push({ task_id: task.id, source_id: task.source_id, status, ...(isTimeout ? {} : { error: String(error.message || '') }) });
      }
    }

    return Response.json({ success: true, due: due.length, dispatched }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: String(error.message || error) }, { status: 200 });
  }
}

