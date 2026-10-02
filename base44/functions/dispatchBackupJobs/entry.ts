import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { dueSlot } from '../../shared/localSchedule.ts';

const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;
const AGENT_ONLINE_MS = 10 * 60 * 1000;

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

function computeNextRun(job, fromMs = Date.now()) {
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

export default async function(req) {
  try {
    if (req.method !== 'POST') return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const manualJobId = body?.job_id;

    if (manualJobId) {
      const user = await base44.auth.me().catch(() => null);
      if (!user || user.role !== 'admin') return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });
    }

    const now = Date.now();
    const jobs = manualJobId
      ? [await base44.asServiceRole.entities.BackupJob.get(manualJobId).catch(() => null)].filter(Boolean)
      : await base44.asServiceRole.entities.BackupJob.filter({ status: 'active' }, '-created_date', 200);
    const dispatched = [];
    const skipped = [];

    for (const job of jobs) {
      const isManual = !!manualJobId;
      if (!job.asset_id) { skipped.push({ job_id: job.id, reason: 'Selecione uma máquina com Sentix Agent' }); continue; }
      if (!isManual) {
        if (job.last_run_status === 'running') { skipped.push({ job_id: job.id, reason: 'Backup já em execução' }); continue; }
        const missed = dueSlot(job, now);
        if (!job.next_run_at && !missed) {
          await base44.asServiceRole.entities.BackupJob.update(job.id, { next_run_at: computeNextRun(job, now) });
          skipped.push({ job_id: job.id, reason: 'Próxima execução agendada' });
          continue;
        }
        if (!missed && Date.parse(job.next_run_at) > now) continue;
      }

      const activeTasks = [
        ...await base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job.id, status: 'pending' }, '-created_date', 1),
        ...await base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job.id, status: 'running' }, '-created_date', 1),
        ...await base44.asServiceRole.entities.AssetTask.filter({ backup_job_id: job.id, status: 'cancel_requested' }, '-created_date', 1),
      ];
      if (activeTasks.length) { skipped.push({ job_id: job.id, reason: 'Já existe uma tarefa deste job em andamento' }); continue; }

      const [storage, asset] = await Promise.all([
        base44.asServiceRole.entities.StorageConnection.get(job.storage_connection_id).catch(() => null),
        base44.asServiceRole.entities.Asset.get(job.asset_id).catch(() => null),
      ]);
      if (!storage || storage.status !== 'connected' || storage.storage_type !== 's3_compatible') {
        skipped.push({ job_id: job.id, reason: 'Storage S3/Wasabi indisponível' }); continue;
      }
      const lastSeen = asset?.last_seen_at ? Date.parse(asset.last_seen_at) : 0;
      if (!asset?.registered_by_agent || !lastSeen || now - lastSeen > AGENT_ONLINE_MS) {
        skipped.push({ job_id: job.id, reason: 'Sentix Agent offline ou sem comunicação recente' }); continue;
      }

      const hostname = job.hostname || asset.hostname || '';
      const history = await base44.asServiceRole.entities.BackupHistory.create({
        backup_job_id: job.id,
        client_id: job.client_id,
        asset_id: job.asset_id,
        hostname,
        storage_connection_id: job.storage_connection_id,
        run_type: isManual ? 'manual' : 'full',
        status: 'running',
        started_at: new Date(now).toISOString(),
      });

      try {
        const task = await base44.asServiceRole.entities.AssetTask.create({
          asset_id: job.asset_id,
          hostname,
          task_type: 'backup_full',
          backup_job_id: job.id,
          parameters: {
            backup_job_id: job.id,
            backup_history_id: history.id,
            storage_connection_id: storage.id,
            storage_type: storage.storage_type,
            source_paths: job.source_paths || [],
            encryption_enabled: job.encryption_enabled !== false,
            backup_type: 'full',
            retention_days: job.retention_days ?? 30,
            database_backup_enabled: job.database_backup_enabled === true,
          },
          status: 'pending',
          requested_by: isManual ? (body?.requested_by || 'manual') : 'system',
        });

        await base44.asServiceRole.entities.BackupJob.update(job.id, {
          last_run_at: new Date(now).toISOString(),
          last_run_status: 'running',
          backup_progress: {},
          next_run_at: computeNextRun(job, now),
        });
        dispatched.push({ job_id: job.id, task_id: task.id, history_id: history.id });
      } catch (error) {
        await base44.asServiceRole.entities.BackupHistory.update(history.id, {
          status: 'failed', completed_at: new Date().toISOString(), error_message: String(error.message || error),
        }).catch(() => {});
        throw error;
      }
    }

    return Response.json({ success: true, dispatched: dispatched.length, skipped: skipped.length, details: { dispatched, skipped } }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: String(error.message || error) }, { status: 200 });
  }
}

