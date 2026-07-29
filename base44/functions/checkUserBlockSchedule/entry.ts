import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const VALID_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function previousDay(day: string) {
  const index = VALID_DAYS.indexOf(day);
  return VALID_DAYS[(index + VALID_DAYS.length - 1) % VALID_DAYS.length];
}

function isScheduleActive(schedule: Record<string, unknown>, dayOfWeek: string, currentTime: string) {
  const days = Array.isArray(schedule?.days) ? schedule.days : [];
  const start = String(schedule.start_time || '');
  const end = String(schedule.end_time || '');
  if (!start || !end) return false;

  if (start < end) {
    return days.includes(dayOfWeek) && currentTime >= start && currentTime < end;
  }

  // Em uma janela noturna (ex.: quarta 18:00-07:00), a parte depois
  // da meia-noite pertence ao agendamento iniciado no dia anterior.
  if (start > end) {
    return (days.includes(dayOfWeek) && currentTime >= start)
      || (days.includes(previousDay(dayOfWeek)) && currentTime < end);
  }

  return false;
}

function normalizeAccount(value: unknown) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^.*\\/, '')
    .split('@')[0];
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 405 });
    }

    const configuredSecret = Deno.env.get('AGENT_SHARED_SECRET');
    if (configuredSecret && req.headers.get('x-agent-secret') !== configuredSecret) {
      return Response.json({ success: false, error: 'Não autorizado' }, { status: 401 });
    }

    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const {
      asset_id,
      hostname,
      client_id,
      windows_account,
      current_user,
      user_email,
      local_day,
      local_time,
    } = body;
    const currentAccount = windows_account || current_user || user_email;

    if ((!asset_id && !hostname) || !currentAccount) {
      return Response.json(
        { success: false, error: 'asset_id/hostname e windows_account são obrigatórios' },
        { status: 400 },
      );
    }

    let asset;
    if (asset_id) {
      asset = await base44.asServiceRole.entities.Asset.get(asset_id);
    } else if (hostname && client_id) {
      const assets = await base44.asServiceRole.entities.Asset.filter({ hostname, client_id }, '-created_date', 1);
      asset = assets[0];
    }

    if (!asset) {
      return Response.json({ success: false, error: 'Ativo não encontrado' }, { status: 404 });
    }

    const windowsAccount = normalizeAccount(currentAccount);
    const schedules = Array.isArray(asset.block_schedule) ? asset.block_schedule : [];
    const userSchedules = schedules.filter((schedule: Record<string, unknown>) => {
      const scheduledAccount = normalizeAccount(schedule?.windows_account || schedule?.user_email);
      return scheduledAccount && scheduledAccount === windowsAccount;
    });

    if (userSchedules.length === 0) {
      return Response.json({ success: true, should_block: false });
    }

    const now = new Date();
    const requestedDay = String(local_day || '').toLowerCase();
    const dayOfWeek = VALID_DAYS.includes(requestedDay) ? requestedDay : VALID_DAYS[now.getDay()];
    const requestedTime = String(local_time || '');
    const currentTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(requestedTime)
      ? requestedTime
      : `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const activeSchedule = userSchedules.find((schedule: Record<string, unknown>) =>
      isScheduleActive(schedule, dayOfWeek, currentTime)
    );

    return Response.json({
      success: true,
      should_block: Boolean(activeSchedule),
      matched_account: activeSchedule ? currentAccount : null,
      reason: activeSchedule
        ? `Usuário bloqueado de ${activeSchedule.start_time} a ${activeSchedule.end_time}`
        : null,
    });
  } catch (error) {
    console.error('Error checking user block schedule:', error);
    return Response.json(
      { success: false, error: error instanceof Error ? error.message : 'Erro interno' },
      { status: 500 },
    );
  }
});
