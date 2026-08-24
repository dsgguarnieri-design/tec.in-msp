import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const DAY_ORDER = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const RUN_TIMEOUT_MS = 26 * 60 * 60 * 1000;

function parseMinutes(value: string, fallback: number) {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return fallback;
  return hours * 60 + minutes;
}

function localParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    day: String(parts.weekday || '').toLowerCase(),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function previousDate(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return {
    dateKey: date.toISOString().slice(0, 10),
    day: DAY_ORDER[date.getUTCDay()],
  };
}

function scheduledRun(policy: any, now: Date) {
  const timeZone = policy.timezone || 'America/Sao_Paulo';
  const local = localParts(now, timeZone);
  const start = parseMinutes(policy.maintenance_start, 22 * 60);
  const end = parseMinutes(policy.maintenance_end, 4 * 60);
  let effectiveDate = local.dateKey;
  let effectiveDay = local.day;
  let withinWindow = false;

  if (start === end) {
    withinWindow = true;
  } else if (start < end) {
    withinWindow = local.minutes >= start && local.minutes < end;
  } else if (local.minutes >= start) {
    withinWindow = true;
  } else if (local.minutes < end) {
    withinWindow = true;
    const previous = previousDate(local.dateKey);
    effectiveDate = previous.dateKey;
    effectiveDay = previous.day;
  }

  const days = Array.isArray(policy.days_of_week) && policy.days_of_week.length
    ? policy.days_of_week
    : ['saturday'];
  const due = withinWindow && days.includes(effectiveDay);
  return { due, runId: `${policy.id}:${effectiveDate}:${policy.maintenance_start || '22:00'}` };
}

function taskTypes(policy: any) {
  const install = policy.execution_mode === 'install';
  const types: string[] = [];
  if (policy.update_windows !== false) types.push(install ? 'windows_update' : 'windows_update_scan');
  if (policy.update_software !== false) types.push(install ? 'software_update_install' : 'software_update_scan');
  return types;
}

async function loadTargets(base44: any, policy: any) {
  const assets = await base44.asServiceRole.entities.Asset.filter(
    { client_id: policy.client_id },
    'hostname',
    500
  );
  const selected = new Set(Array.isArray(policy.asset_ids) ? policy.asset_ids : []);
  return (assets || []).filter((asset: any) => {
    if (!asset?.id || !asset?.hostname) return false;
    if (policy.target_mode === 'selected_assets' && !selected.has(asset.id)) return false;
    return String(asset.operating_system || '').toLowerCase().includes('windows');
  });
}

async function dispatchRing(base44: any, policy: any, assets: any[], runId: string, ring: 'pilot' | 'full', requestedBy: string) {
  const types = taskTypes(policy);
  let created = 0;
  for (const asset of assets) {
    for (const taskType of types) {
      const existing = await base44.asServiceRole.entities.AssetTask.filter(
        { asset_id: asset.id, patch_run_id: runId, task_type: taskType },
        '-created_date',
        1
      );
      if (existing?.length) continue;
      await base44.asServiceRole.entities.AssetTask.create({
        asset_id: asset.id,
        hostname: asset.hostname,
        patch_policy_id: policy.id,
        patch_run_id: runId,
        deployment_ring: ring,
        task_type: taskType,
        parameters: { update_all: true, allow_reboot: false },
        status: 'pending',
        requested_by: requestedBy,
      });
      created += 1;
    }
  }
  return created;
}

async function runTasks(base44: any, policy: any, ring: 'pilot' | 'full') {
  return await base44.asServiceRole.entities.AssetTask.filter(
    { patch_policy_id: policy.id, patch_run_id: policy.last_run_key, deployment_ring: ring },
    '-created_date',
    500
  );
}

function timedOut(policy: any, now: Date) {
  const startedAt = policy.last_run_at ? new Date(policy.last_run_at).getTime() : 0;
  return Number.isFinite(startedAt) && startedAt > 0 && now.getTime() - startedAt > RUN_TIMEOUT_MS;
}

async function writeAudit(base44: any, policy: any, action: string, description: string, metadata: any = {}) {
  await base44.asServiceRole.entities.AuditLog.create({
    action,
    entity_type: 'PatchPolicy',
    entity_id: policy.id,
    client_id: policy.client_id,
    description,
    user_email: 'system:patch-policy',
    user_role: 'system',
    metadata,
  }).catch(() => null);
}

async function alertAdmins(base44: any, policy: any, runId: string, kind: string, message: string, tasks: any[] = []) {
  const alertKey = `${runId}:${kind}`;
  if (policy.last_alerted_run_id === alertKey) return;
  try {
    const [users, client] = await Promise.all([
      base44.asServiceRole.entities.User.list('-created_date', 100),
      policy.client_id ? base44.asServiceRole.entities.Client.get(policy.client_id).catch(() => null) : null,
    ]);
    const adminEmails = (users || []).filter((user: any) => user.role === 'admin' && user.email).map((user: any) => user.email);
    const failedHosts = [...new Set(tasks.filter((task: any) => task.status === 'failed').map((task: any) => task.hostname).filter(Boolean))];
    const rebootHosts = [...new Set(tasks.filter((task: any) => task.result?.reboot_required).map((task: any) => task.hostname).filter(Boolean))];
    const subject = kind === 'reboot_required'
      ? `[SENTIX AI] Reinicializacao pendente - ${policy.name}`
      : `[SENTIX AI] Politica de patches requer atencao - ${policy.name}`;
    const body = [
      `Politica: ${policy.name}`,
      `Empresa: ${client?.name || policy.client_id || 'N/A'}`,
      `Execucao: ${runId}`,
      '',
      message,
      failedHosts.length ? `Maquinas com falha: ${failedHosts.join(', ')}` : '',
      rebootHosts.length ? `Maquinas aguardando reinicializacao: ${rebootHosts.join(', ')}` : '',
      '',
      'Acesse Ativos > Politicas de patches no SENTIX AI para consultar os detalhes.',
    ].filter(Boolean).join('\n');
    for (const email of adminEmails) {
      await base44.asServiceRole.integrations.Core.SendEmail({ to: email, subject, body }).catch(() => null);
    }
    await base44.asServiceRole.entities.PatchPolicy.update(policy.id, { last_alerted_run_id: alertKey }).catch(() => null);
  } catch { /* nao interromper o workflow por falha de notificacao */ }
  await writeAudit(base44, policy, `patch_policy_${kind}`, message, { run_id: runId, task_count: tasks.length });
}

async function updateActiveRun(base44: any, policy: any, now: Date, requestedBy: string) {
  if (policy.rollout_stage === 'pilot_running') {
    const pilotTasks = await runTasks(base44, policy, 'pilot');
    const pending = pilotTasks.filter((task: any) => task.status === 'pending');
    const failed = pilotTasks.filter((task: any) => task.status === 'failed');
    if (pending.length && !timedOut(policy, now)) return { handled: true, state: 'piloto em execucao' };
    if (!pilotTasks.length || pending.length || failed.length) {
      const reason = !pilotTasks.length
        ? 'Nenhuma tarefa piloto foi encontrada'
        : `Expansao bloqueada: ${failed.length + pending.length} tarefa(s) piloto sem sucesso`;
      await base44.asServiceRole.entities.PatchPolicy.update(policy.id, {
        rollout_stage: 'blocked',
        last_run_status: 'blocked',
        last_error: reason,
      });
      await alertAdmins(base44, policy, policy.last_run_key, 'blocked', reason, pilotTasks);
      return { handled: true, state: 'bloqueado', error: reason };
    }

    const targets = await loadTargets(base44, policy);
    const pilotIds = new Set(Array.isArray(policy.pilot_asset_ids) ? policy.pilot_asset_ids : []);
    const fullTargets = targets.filter((asset: any) => !pilotIds.has(asset.id));
    if (!fullTargets.length) {
      await base44.asServiceRole.entities.PatchPolicy.update(policy.id, {
        rollout_stage: 'completed',
        last_run_status: 'success',
        last_error: '',
      });
      const rebootCount = pilotTasks.filter((task: any) => task.result?.reboot_required).length;
      if (rebootCount) await alertAdmins(base44, policy, policy.last_run_key, 'reboot_required', `${rebootCount} tarefa(s) concluida(s) exigem reinicializacao`, pilotTasks);
      else await writeAudit(base44, policy, 'patch_policy_success', 'Politica concluida somente com o grupo piloto', { run_id: policy.last_run_key });
      return { handled: true, state: 'concluido somente com piloto' };
    }
    if (policy.enabled === false) return { handled: true, state: 'piloto pausado; expansao suspensa' };
    const nextAt = policy.next_full_run_at ? new Date(policy.next_full_run_at).getTime() : 0;
    if (nextAt && now.getTime() < nextAt) return { handled: true, state: 'piloto aprovado; aguardando intervalo' };
    const created = await dispatchRing(base44, policy, fullTargets, policy.last_run_key, 'full', requestedBy);
    await base44.asServiceRole.entities.PatchPolicy.update(policy.id, {
      rollout_stage: 'full_running',
      last_run_status: 'running',
      last_dispatched_count: Number(policy.last_dispatched_count || 0) + created,
      last_error: '',
    });
    await writeAudit(base44, policy, 'patch_policy_full_dispatched', `Grupo completo recebeu ${created} tarefa(s)`, { run_id: policy.last_run_key });
    return { handled: true, state: 'anel completo despachado', created };
  }

  if (policy.rollout_stage === 'full_running') {
    const fullTasks = await runTasks(base44, policy, 'full');
    const pending = fullTasks.filter((task: any) => task.status === 'pending');
    const failed = fullTasks.filter((task: any) => task.status === 'failed');
    if (pending.length && !timedOut(policy, now)) return { handled: true, state: 'anel completo em execucao' };
    const success = fullTasks.length > 0 && pending.length === 0 && failed.length === 0;
    const reason = success ? '' : `Execucao concluida com ${failed.length + pending.length} tarefa(s) sem sucesso`;
    await base44.asServiceRole.entities.PatchPolicy.update(policy.id, {
      rollout_stage: success ? 'completed' : 'blocked',
      last_run_status: success ? 'success' : 'failed',
      last_error: reason,
    });
    const rebootCount = fullTasks.filter((task: any) => task.result?.reboot_required).length;
    if (!success) await alertAdmins(base44, policy, policy.last_run_key, 'failed', reason, fullTasks);
    else if (rebootCount) await alertAdmins(base44, policy, policy.last_run_key, 'reboot_required', `${rebootCount} tarefa(s) concluida(s) exigem reinicializacao`, fullTasks);
    else await writeAudit(base44, policy, 'patch_policy_success', 'Politica de patches concluida sem falhas', { run_id: policy.last_run_key, task_count: fullTasks.length });
    return { handled: true, state: success ? 'concluido' : 'falhou', error: reason || undefined };
  }

  return { handled: false };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const manualPolicyId = body?.policy_id;
    let requestedBy = 'system:patch-policy';

    if (manualPolicyId) {
      const user = await base44.auth.me().catch(() => null);
      if (!user || user.role !== 'admin') {
        return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
      }
      requestedBy = user.email || 'admin';
    }

    const policies = manualPolicyId
      ? [await base44.asServiceRole.entities.PatchPolicy.get(manualPolicyId).catch(() => null)].filter(Boolean)
      : await base44.asServiceRole.entities.PatchPolicy.list('-created_date', 200);
    const now = new Date();
    const details: any[] = [];

    for (const policy of policies) {
      const active = await updateActiveRun(base44, policy, now, requestedBy);
      if (active.handled) {
        details.push({ policy_id: policy.id, ...active });
        continue;
      }

      if (!manualPolicyId && policy.enabled === false) continue;

      const schedule = scheduledRun(policy, now);
      const force = Boolean(manualPolicyId && body?.force);
      if (!force && (!schedule.due || policy.last_run_key === schedule.runId)) continue;

      const runId = force ? `${policy.id}:manual:${now.toISOString()}` : schedule.runId;
      const targets = await loadTargets(base44, policy);
      if (!targets.length || taskTypes(policy).length === 0) {
        const reason = !targets.length ? 'Nenhum ativo Windows encontrado para a politica' : 'Nenhum tipo de atualizacao habilitado';
        await base44.asServiceRole.entities.PatchPolicy.update(policy.id, {
          last_run_key: runId,
          last_run_at: now.toISOString(),
          last_run_status: 'failed',
          rollout_stage: 'blocked',
          last_error: reason,
          last_dispatched_count: 0,
        });
        await alertAdmins(base44, policy, runId, 'failed', reason);
        details.push({ policy_id: policy.id, state: 'falhou', error: reason });
        continue;
      }

      let ring: 'pilot' | 'full' = 'full';
      let dispatchTargets = targets;
      if (policy.rollout_mode === 'pilot_then_all') {
        const pilotIds = new Set(Array.isArray(policy.pilot_asset_ids) ? policy.pilot_asset_ids : []);
        dispatchTargets = targets.filter((asset: any) => pilotIds.has(asset.id));
        ring = 'pilot';
        if (!dispatchTargets.length) {
          const reason = 'Selecione ao menos um ativo piloto valido';
          await base44.asServiceRole.entities.PatchPolicy.update(policy.id, {
            last_run_key: runId,
            last_run_at: now.toISOString(),
            last_run_status: 'blocked',
            rollout_stage: 'blocked',
            last_error: reason,
            last_dispatched_count: 0,
          });
          await alertAdmins(base44, policy, runId, 'blocked', reason);
          details.push({ policy_id: policy.id, state: 'bloqueado', error: reason });
          continue;
        }
      }

      const created = await dispatchRing(base44, policy, dispatchTargets, runId, ring, requestedBy);
      const delayHours = Math.min(168, Math.max(1, Number(policy.pilot_delay_hours || 24)));
      await base44.asServiceRole.entities.PatchPolicy.update(policy.id, {
        last_run_key: runId,
        last_run_at: now.toISOString(),
        last_run_status: 'running',
        rollout_stage: ring === 'pilot' ? 'pilot_running' : 'full_running',
        next_full_run_at: ring === 'pilot' ? new Date(now.getTime() + delayHours * 60 * 60 * 1000).toISOString() : null,
        last_error: '',
        last_dispatched_count: created,
      });
      await writeAudit(base44, policy, 'patch_policy_dispatched', `${created} tarefa(s) despachada(s) para o grupo ${ring}`, { run_id: runId, ring });
      details.push({ policy_id: policy.id, state: ring === 'pilot' ? 'piloto despachado' : 'despachado', created });
    }

    return Response.json({ success: true, processed: details.length, details }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
