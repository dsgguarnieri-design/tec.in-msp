import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

// Orçamento de execução: cada backup de fonte leva até ~4,5 min; quando o
// tempo desta função acaba, as tarefas restantes continuam vencidas e a
// próxima passada do workflow (a cada 15 min) as despacha.
const RUN_BUDGET_MS = 4 * 60 * 1000;

// Próxima ocorrência no horário de Brasília (UTC-3, sem DST desde 2019).
function computeNextRun(task) {
  const nowMs = Date.now();
  const BRT_OFFSET_MS = 3 * 60 * 60 * 1000; // Brasília = UTC-3 (sem DST)
  const brtNow = new Date(nowMs - BRT_OFFSET_MS); // relógio de Brasília lido nos getters UTC
  const dayStartUtc = Date.UTC(brtNow.getUTCFullYear(), brtNow.getUTCMonth(), brtNow.getUTCDate()) + BRT_OFFSET_MS; // 00:00 BRT em UTC

  if (task.frequency === 'hourly') {
    return new Date((Math.floor(nowMs / 3600000) + 1) * 3600000).toISOString();
  }
  if (task.frequency === 'every_6h') {
    for (const h of [0, 6, 12, 18]) {
      const cand = dayStartUtc + h * 3600000;
      if (cand > nowMs) return new Date(cand).toISOString();
    }
    return new Date(dayStartUtc + 24 * 3600000).toISOString();
  }
  const parts = String(task.run_at_time || '02:00').split(':').map(Number);
  const slotToday = dayStartUtc + ((parts[0] || 0) * 60 + (parts[1] || 0)) * 60000;
  if (task.frequency === 'daily') {
    return new Date(slotToday > nowMs ? slotToday : slotToday + 24 * 3600000).toISOString();
  }
  if (task.frequency === 'weekly') {
    const target = Number.isFinite(Number(task.day_of_week)) ? Number(task.day_of_week) : 1;
    const diff = (target - brtNow.getUTCDay() + 7) % 7;
    let cand = slotToday + diff * 24 * 3600000;
    if (cand <= nowMs) cand += 7 * 24 * 3600000;
    return new Date(cand).toISOString();
  }
  return new Date(nowMs + 24 * 3600000).toISOString();
}

// Despacha as rotinas de backup SaaS vencidas, invocando o backup da fonte
// correspondente. Rotinas recém-criadas apenas recebem a primeira
// agenda (não disparam backup imediatamente).
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Ação de backup restrita a administradores' }, { status: user ? 403 : 401 });
    }
    if (!user) {
      return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
    }

    const tasks = await base44.asServiceRole.entities.SaaSBackupTask
      .filter({ enabled: true }, 'created_date', 200);
    const now = Date.now();
    const due = tasks.filter(t => !t.next_run_at || Date.parse(t.next_run_at) <= now);

    if (due.length === 0) {
      return Response.json({ success: true, due: 0, dispatched: [] }, { status: 200 });
    }

    const deadline = Date.now() + RUN_BUDGET_MS;
    const dispatched = [];
    const seenSources = new Set();

    for (const task of due) {
      // Rotina nova: agenda a primeira execução. Se o horário de hoje
      // (desta semana) passou há menos de 10 minutos, despacha em seguida
      // em vez de pular direto para o próximo ciclo.
      if (!task.next_run_at) {
        const next = computeNextRun(task);
        let initNext = next;
        if (task.frequency === 'daily' || task.frequency === 'weekly') {
          const period = task.frequency === 'daily' ? 24 * 3600000 : 7 * 24 * 3600000;
          const lastSlot = Date.parse(next) - period;
          if (now - lastSlot <= 10 * 60000) initNext = new Date(lastSlot).toISOString();
        }
        await base44.asServiceRole.entities.SaaSBackupTask
          .update(task.id, { next_run_at: initNext }).catch(() => {});
        if (initNext === next) continue;
        // cai no despacho abaixo e re-agenda o próximo ciclo após executar
      }
      if (seenSources.has(task.source_id)) continue;
      if (Date.now() > deadline - 60 * 1000) break;

      seenSources.add(task.source_id);
      // Agenda a próxima ocorrência ANTES de despachar (evita duplo despacho)
      await base44.asServiceRole.entities.SaaSBackupTask
        .update(task.id, { next_run_at: computeNextRun(task) }).catch(() => {});

      const dispatchStart = Date.now();
      try {
        const res = await base44.functions.invoke('dispatchSaaSBackup', { source_id: task.source_id, backup_mode: task.backup_mode || 'full' });
        const data = res && res.data ? res.data : res;
        const result = (data?.results || []).find(r => r.source_id === task.source_id);
        const status = !result || result.success !== true ? 'failed' : ((result.has_issues || result.timed_out) ? 'partial' : 'success');
        await base44.asServiceRole.entities.SaaSBackupTask.update(task.id, {
          last_run_at: new Date().toISOString(),
          last_run_status: status
        }).catch(() => {});
        dispatched.push({ task_id: task.id, source_id: task.source_id, status });
      } catch (e) {
        // 524/timeout do gateway: o backup continua executando no servidor.
        // A função de backup registra o desfecho no BackupHistory —
        // aguardamos esse registro por até 2 min em vez de marcar falha.
        const isTimeout = e?.response?.status === 524 || /524|timeout/i.test(String(e?.message || ''));
        let status = 'failed';
        if (isTimeout) {
          const pollEnd = Date.now() + 120 * 1000;
          let resolved = false;
          while (Date.now() < pollEnd) {
            await new Promise(r => setTimeout(r, 20000));
            const hist = await base44.asServiceRole.entities.BackupHistory
              .filter({ backup_job_id: task.source_id }, '-created_date', 1).catch(() => []);
            const h = hist[0];
            if (!h || Date.parse(h.started_at) < dispatchStart - 5000) break; // backup não chegou a iniciar
            if (h.status && h.status !== 'running') { status = h.status; resolved = true; break; }
          }
          if (!resolved) status = 'partial'; // ainda em andamento — resultado não confirmado
        }
        await base44.asServiceRole.entities.SaaSBackupTask.update(task.id, {
          last_run_at: new Date().toISOString(),
          last_run_status: status
        }).catch(() => {});
        dispatched.push({ task_id: task.id, source_id: task.source_id, status, ...(isTimeout ? {} : { error: String(e.message || '') }) });
      }
    }

    return Response.json({ success: true, due: due.length, dispatched }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: String(error.message || error) }, { status: 200 });
  }
}