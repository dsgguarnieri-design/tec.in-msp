import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const LATEST_AGENT_VERSION = '4.10.11';
const SYSTEM_EMAIL = 'monitoramento@sentix.local';
const ACTIVE_TICKET_STATUSES = new Set(['open', 'in_progress', 'service_completed', 'reopened']);

const DEFAULT_RULES = [
  {
    rule_key: 'cpu_high',
    name: 'CPU em uso crítico',
    description: 'Dispara quando o uso de CPU permanece acima do limite configurado.',
    enabled: true,
    action: 'open_ticket',
    priority: 'Alta',
    threshold: 90,
    duration_minutes: 15,
    cooldown_hours: 24,
    auto_resolve: true,
    category: 'Infraestrutura',
  },
  {
    rule_key: 'memory_high',
    name: 'Memória em uso crítico',
    description: 'Dispara quando o consumo de memória permanece acima do limite.',
    enabled: true,
    action: 'open_ticket',
    priority: 'Alta',
    threshold: 90,
    duration_minutes: 15,
    cooldown_hours: 24,
    auto_resolve: true,
    category: 'Infraestrutura',
  },
  {
    rule_key: 'disk_high',
    name: 'Disco com pouco espaço',
    description: 'Dispara quando algum volume ultrapassa o percentual de uso definido.',
    enabled: true,
    action: 'open_ticket',
    priority: 'Alta',
    threshold: 90,
    duration_minutes: 10,
    cooldown_hours: 24,
    auto_resolve: true,
    category: 'Hardware',
  },
  {
    rule_key: 'agent_offline',
    name: 'Agente offline',
    description: 'Dispara após o ativo ficar sem comunicação pelo período configurado.',
    enabled: true,
    action: 'open_ticket',
    priority: 'Média',
    threshold: 15,
    duration_minutes: 0,
    cooldown_hours: 24,
    auto_resolve: true,
    category: 'Infraestrutura',
  },
  {
    rule_key: 'antivirus_risk',
    name: 'Endpoint em risco',
    description: 'Dispara para ameaça ativa, proteção desativada ou endpoint em risco.',
    enabled: true,
    action: 'open_ticket',
    priority: 'Crítica',
    threshold: 1,
    duration_minutes: 0,
    cooldown_hours: 12,
    auto_resolve: true,
    category: 'Segurança',
  },
  {
    rule_key: 'backup_failure',
    name: 'Falha de backup',
    description: 'Dispara quando a execução mais recente de backup do ativo falhar.',
    enabled: true,
    action: 'open_ticket',
    priority: 'Crítica',
    threshold: 1,
    duration_minutes: 0,
    cooldown_hours: 24,
    auto_resolve: false,
    category: 'Backup',
  },
  {
    rule_key: 'remote_task_failure',
    name: 'Falhas remotas recorrentes',
    description: 'Dispara após a quantidade configurada de tarefas remotas falhar em uma hora.',
    enabled: true,
    action: 'open_ticket',
    priority: 'Alta',
    threshold: 2,
    duration_minutes: 0,
    cooldown_hours: 12,
    auto_resolve: false,
    category: 'Infraestrutura',
  },
  {
    rule_key: 'agent_outdated',
    name: 'Agente desatualizado',
    description: 'Dispara quando um agente online permanece abaixo da versão atual.',
    enabled: true,
    action: 'notify_only',
    priority: 'Média',
    threshold: 1,
    duration_minutes: 60,
    cooldown_hours: 24,
    auto_resolve: true,
    category: 'Software',
  },
];

const normalizeEmail = (value: unknown) => String(value || '').trim().toLowerCase();
const numberValue = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

function isVersionOlder(currentValue: unknown, latestValue: string) {
  const parse = (value: unknown) => String(value || '').replace(/^v/i, '').split('.').map((part) => Number.parseInt(part, 10) || 0);
  const current = parse(currentValue);
  const latest = parse(latestValue);
  const length = Math.max(current.length, latest.length);
  for (let index = 0; index < length; index += 1) {
    if ((current[index] || 0) < (latest[index] || 0)) return true;
    if ((current[index] || 0) > (latest[index] || 0)) return false;
  }
  return false;
}

async function ensureDefaultRules(base44: any) {
  const existing = await base44.asServiceRole.entities.AlertAutomationRule.list('rule_key', 100).catch(() => []);
  const existingKeys = new Set((existing || []).map((rule: any) => rule.rule_key));
  const missing = DEFAULT_RULES.filter((rule) => !existingKeys.has(rule.rule_key));
  if (missing.length > 0) {
    await base44.asServiceRole.entities.AlertAutomationRule.bulkCreate(missing);
  }
  return await base44.asServiceRole.entities.AlertAutomationRule.list('rule_key', 100);
}

async function getManagerEmails(base44: any, client: any) {
  const allowed = new Set([
    normalizeEmail(client?.email),
    ...(client?.shared_with || []).map(normalizeEmail),
  ].filter(Boolean));
  if (allowed.size === 0) return [];
  const users = await base44.asServiceRole.entities.User.list('-created_date', 1000).catch(() => []);
  return Array.from(new Set(
    users
      .filter((user: any) => user.role === 'gestor' && allowed.has(normalizeEmail(user.email)))
      .map((user: any) => normalizeEmail(user.email))
      .filter(Boolean)
  ));
}

function createTicketNumber() {
  const now = new Date();
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
  return `#AUTO-${date}-${suffix}`;
}

async function openAutomatedTicket(base44: any, rule: any, condition: any, fingerprint: string) {
  const matching = await base44.asServiceRole.entities.SupportTicket.filter({ alert_fingerprint: fingerprint }, '-created_date', 20).catch(() => []);
  const active = (matching || []).find((ticket: any) => ACTIVE_TICKET_STATUSES.has(ticket.status));
  if (active) return active;

  const client = await base44.asServiceRole.entities.Client.get(condition.client_id).catch(() => null);
  if (!client) return null;
  const managerEmails = await getManagerEmails(base44, client);
  const ticketNumber = createTicketNumber();
  const ticket = await base44.asServiceRole.entities.SupportTicket.create({
    client_id: condition.client_id,
    asset_id: condition.asset_id,
    ticket_number: ticketNumber,
    category: rule.category || 'Infraestrutura',
    priority: rule.priority || 'Média',
    subject: `[Automático] ${condition.summary}`,
    description: [
      'Chamado criado automaticamente pelo monitoramento do agente Sentix AI.',
      '',
      `Ativo: ${condition.hostname || 'Não informado'}`,
      `Regra: ${rule.name}`,
      `Diagnóstico: ${condition.details}`,
      '',
      'Valide o cenário antes de executar qualquer ação remota no equipamento.',
    ].join('\n'),
    status: 'open',
    opened_by_name: 'Sentix AI · Monitoramento automático',
    opened_by_email: SYSTEM_EMAIL,
    opened_by_phone: '',
    shared_with: managerEmails,
    source: 'agent_alert',
    alert_rule_key: rule.rule_key,
    alert_fingerprint: fingerprint,
    notification_admin_only: true,
    auto_resolve_enabled: rule.auto_resolve === true,
    unread_count_admin: 1,
    unread_count_gestor: 0,
    unread_count_client: 0,
    is_demo: Boolean(condition.is_demo),
  });

  await base44.asServiceRole.entities.TicketHistory.create({
    ticket_id: ticket.id,
    ticket_number: ticketNumber,
    action: 'created',
    description: `Chamado automático criado por ${rule.name}: ${condition.details}`,
    user_name: 'Sentix AI',
    user_email: SYSTEM_EMAIL,
    requester_email: SYSTEM_EMAIL,
    user_role: 'system',
    shared_with: [],
  }).catch(() => null);

  return ticket;
}

async function resolveAutomatedTicket(base44: any, state: any, rule: any) {
  if (!rule.auto_resolve || !state?.ticket_id) return;
  const ticket = await base44.asServiceRole.entities.SupportTicket.get(state.ticket_id).catch(() => null);
  if (!ticket || !ACTIVE_TICKET_STATUSES.has(ticket.status)) return;
  await base44.asServiceRole.entities.SupportTicket.update(ticket.id, {
    status: 'resolved',
    timer_status: ticket.timer_status === 'running' ? 'completed' : ticket.timer_status,
  });
  await base44.asServiceRole.entities.TicketHistory.create({
    ticket_id: ticket.id,
    ticket_number: ticket.ticket_number,
    action: 'status_changed',
    field: 'status',
    old_value: ticket.status,
    new_value: 'resolved',
    description: 'Alerta normalizado e chamado resolvido automaticamente pelo Sentix AI.',
    user_name: 'Sentix AI',
    user_email: SYSTEM_EMAIL,
    requester_email: SYSTEM_EMAIL,
    user_role: 'system',
    shared_with: [],
  }).catch(() => null);
}

function buildCondition(rule: any, asset: any, context: any) {
  const nowMs = context.nowMs;
  const lastSeenMs = new Date(asset.last_seen_at || 0).getTime();
  const minutesOffline = Number.isFinite(lastSeenMs) && lastSeenMs > 0 ? (nowMs - lastSeenMs) / 60000 : 999999;
  const isOnline = minutesOffline < 3;
  const performanceAt = new Date(asset.performance_collected_at || 0).getTime();
  const performanceFresh = Number.isFinite(performanceAt) && performanceAt > 0 && nowMs - performanceAt <= 10 * 60000;
  const base = { asset_id: asset.id, client_id: asset.client_id, hostname: asset.hostname || 'Ativo', is_demo: Boolean(asset.is_demo) };
  const threshold = numberValue(rule.threshold);

  if (rule.rule_key === 'cpu_high') {
    const value = numberValue(asset.cpu_usage_pct, -1);
    return { ...base, active: isOnline && performanceFresh && value >= threshold, value, summary: `CPU crítica em ${base.hostname}`, details: `Uso de CPU em ${value}% (limite: ${threshold}%).` };
  }
  if (rule.rule_key === 'memory_high') {
    const value = numberValue(asset.memory_usage_pct, -1);
    return { ...base, active: isOnline && performanceFresh && value >= threshold, value, summary: `Memória crítica em ${base.hostname}`, details: `Uso de memória em ${value}% (limite: ${threshold}%).` };
  }
  if (rule.rule_key === 'disk_high') {
    const disks = Array.isArray(asset.disks) ? asset.disks : [];
    const criticalDisk = disks.reduce((highest: any, disk: any) => numberValue(disk?.used_pct) > numberValue(highest?.used_pct) ? disk : highest, null);
    const value = numberValue(criticalDisk?.used_pct, -1);
    return { ...base, active: isOnline && value >= threshold, value, summary: `Pouco espaço em disco em ${base.hostname}`, details: `Volume ${criticalDisk?.name || 'não identificado'} com ${value}% utilizado (limite: ${threshold}%).` };
  }
  if (rule.rule_key === 'agent_offline') {
    const neverSeen = !Number.isFinite(lastSeenMs) || lastSeenMs <= 0;
    const value = neverSeen ? 0 : Math.max(0, Math.round(minutesOffline));
    return { ...base, active: neverSeen || value >= threshold, value, summary: `Agente offline em ${base.hostname}`, details: neverSeen ? `Sem comunicação registrada (limite: ${threshold} minutos).` : `Sem comunicação há aproximadamente ${value} minuto(s) (limite: ${threshold}).` };
  }
  if (rule.rule_key === 'antivirus_risk') {
    const threats = numberValue(asset.av_threats_count);
    const statusRisk = ['at_risk', 'unprotected'].includes(asset.av_protection_status);
    const licenseRisk = ['expired', 'inactive'].includes(asset.av_license_status);
    const value = threats > 0 ? threats : (statusRisk || licenseRisk ? 1 : 0);
    return { ...base, active: isOnline && value >= threshold, value, summary: `Proteção requer atenção em ${base.hostname}`, details: `Status: ${asset.av_protection_status || 'indefinido'}; ameaças ativas: ${threats}; licença: ${asset.av_license_status || 'indefinida'}.` };
  }
  if (rule.rule_key === 'backup_failure') {
    const backup = context.latestBackupByAsset.get(asset.id);
    const backupAt = new Date(backup?.completed_at || backup?.created_date || 0).getTime();
    const isRecent = backupAt > 0 && nowMs - backupAt <= 24 * 60 * 60000;
    const active = isRecent && backup?.status === 'failed';
    return { ...base, active, value: active ? 1 : 0, summary: `Falha de backup em ${base.hostname}`, details: backup?.error_message || 'A execução mais recente do backup falhou.' };
  }
  if (rule.rule_key === 'remote_task_failure') {
    const value = context.failedTasksByAsset.get(asset.id) || 0;
    return { ...base, active: value >= threshold, value, summary: `Falhas remotas recorrentes em ${base.hostname}`, details: `${value} tarefa(s) remota(s) falharam na última hora (limite: ${threshold}).` };
  }
  if (rule.rule_key === 'agent_outdated') {
    const active = isOnline && asset.registered_by_agent && isVersionOlder(asset.agent_version, LATEST_AGENT_VERSION);
    return { ...base, active, value: active ? 1 : 0, summary: `Agente desatualizado em ${base.hostname}`, details: `Versão instalada: ${asset.agent_version || 'não informada'}; versão atual: ${LATEST_AGENT_VERSION}.` };
  }
  return { ...base, active: false, value: 0, summary: rule.name, details: 'Regra sem avaliador configurado.' };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (user && user.role !== 'admin') {
      return Response.json({ success: false, error: 'Somente administradores podem executar esta análise.' }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const rules = await ensureDefaultRules(base44);
    if (body?.mode === 'seed_only') {
      return Response.json({ success: true, rules_created: rules.length });
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const nowMs = now.getTime();
    const [assets, states, backupHistory, tasks] = await Promise.all([
      base44.asServiceRole.entities.Asset.list('-updated_date', 1000),
      base44.asServiceRole.entities.MonitoringAlert.list('-updated_date', 2000).catch(() => []),
      base44.asServiceRole.entities.BackupHistory.list('-created_date', 2000).catch(() => []),
      base44.asServiceRole.entities.AssetTask.list('-created_date', 2000).catch(() => []),
    ]);

    const latestBackupByAsset = new Map();
    for (const backup of backupHistory || []) {
      if (backup.asset_id && !latestBackupByAsset.has(backup.asset_id) && backup.run_type !== 'restore') {
        latestBackupByAsset.set(backup.asset_id, backup);
      }
    }
    const failedTasksByAsset = new Map();
    const taskWindowStart = nowMs - 60 * 60000;
    for (const task of tasks || []) {
      const taskAt = new Date(task.executed_at || task.created_date || 0).getTime();
      if (task.asset_id && task.status === 'failed' && taskAt >= taskWindowStart) {
        failedTasksByAsset.set(task.asset_id, (failedTasksByAsset.get(task.asset_id) || 0) + 1);
      }
    }
    const stateByFingerprint = new Map();
    for (const state of states || []) {
      if (state.fingerprint && !stateByFingerprint.has(state.fingerprint)) stateByFingerprint.set(state.fingerprint, state);
    }

    const enabledRules = (rules || []).filter((rule: any) => rule.enabled !== false);
    const context = { nowMs, latestBackupByAsset, failedTasksByAsset };
    let observed = 0;
    let triggered = 0;
    let resolved = 0;
    let ticketsCreated = 0;

    for (const asset of assets || []) {
      if (!asset?.id || !asset?.client_id) continue;
      for (const rule of enabledRules) {
        const condition = buildCondition(rule, asset, context);
        const fingerprint = `${rule.rule_key}:${asset.id}`;
        let state = stateByFingerprint.get(fingerprint);

        if (!condition.active) {
          if (state && state.status !== 'resolved') {
            await resolveAutomatedTicket(base44, state, rule);
            state = await base44.asServiceRole.entities.MonitoringAlert.update(state.id, {
              status: 'resolved',
              resolved_at: nowIso,
              last_value: condition.value,
              details: condition.details,
            });
            stateByFingerprint.set(fingerprint, state);
            resolved += 1;
          }
          continue;
        }

        if (state?.status === 'resolved') {
          const cooldownMs = numberValue(rule.cooldown_hours, 24) * 60 * 60000;
          const resolvedAt = new Date(state.resolved_at || 0).getTime();
          if (resolvedAt > 0 && nowMs - resolvedAt < cooldownMs) continue;
          state = await base44.asServiceRole.entities.MonitoringAlert.update(state.id, {
            status: 'observing',
            first_detected_at: nowIso,
            last_detected_at: nowIso,
            summary: condition.summary,
            details: condition.details,
            last_value: condition.value,
            priority: rule.priority,
          });
          stateByFingerprint.set(fingerprint, state);
        }

        if (!state) {
          state = await base44.asServiceRole.entities.MonitoringAlert.create({
            fingerprint,
            rule_key: rule.rule_key,
            rule_name: rule.name,
            asset_id: asset.id,
            client_id: asset.client_id,
            hostname: asset.hostname || '',
            status: 'observing',
            priority: rule.priority,
            summary: condition.summary,
            details: condition.details,
            last_value: condition.value,
            first_detected_at: nowIso,
            last_detected_at: nowIso,
            notification_admin_only: true,
            is_demo: Boolean(asset.is_demo),
          });
          stateByFingerprint.set(fingerprint, state);
          observed += 1;
        } else if (state.status === 'observing') {
          state = await base44.asServiceRole.entities.MonitoringAlert.update(state.id, {
            last_detected_at: nowIso,
            last_value: condition.value,
            summary: condition.summary,
            details: condition.details,
          });
          stateByFingerprint.set(fingerprint, state);
        } else if (state.status === 'triggered') {
          await base44.asServiceRole.entities.MonitoringAlert.update(state.id, {
            last_detected_at: nowIso,
            last_value: condition.value,
            details: condition.details,
          });
          continue;
        }

        const firstDetected = new Date(state.first_detected_at || nowIso).getTime();
        const durationMs = numberValue(rule.duration_minutes) * 60000;
        if (nowMs - firstDetected < durationMs) continue;

        let ticket = null;
        if (rule.action === 'open_ticket') {
          ticket = await openAutomatedTicket(base44, rule, condition, fingerprint);
          if (ticket && !state.ticket_id) ticketsCreated += 1;
        }
        state = await base44.asServiceRole.entities.MonitoringAlert.update(state.id, {
          status: 'triggered',
          triggered_at: nowIso,
          last_detected_at: nowIso,
          ...(ticket ? { ticket_id: ticket.id, ticket_number: ticket.ticket_number } : {}),
          notification_admin_only: true,
        });
        stateByFingerprint.set(fingerprint, state);
        triggered += 1;
      }
    }

    return Response.json({
      success: true,
      evaluated_assets: assets.length,
      enabled_rules: enabledRules.length,
      observed,
      triggered,
      resolved,
      tickets_created: ticketsCreated,
      evaluated_at: nowIso,
    });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});