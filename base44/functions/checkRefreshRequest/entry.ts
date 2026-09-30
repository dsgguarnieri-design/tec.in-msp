import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const LATEST_AGENT_VERSION = "4.10.3";
// Release 4.10.3: Explorer com arquivos e backup local resiliente.
// Propaga automaticamente a versão atual, incluindo o fluxo de backup local.
// Máquinas v5-enrolled usam o Sentix Updater independente e ignoram este caminho.
const PUSH_AUTO_UPDATE = true;
const UPDATE_LEASE_MS = 6 * 60 * 1000;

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

Deno.serve(async (req) => {
  const emptyResp = { refresh: false, removal: false, pending_uninstalls: [], screenshot_requested: false, activity_monitoring_enabled: false, latest_agent_version: null, force_update: false };
  try {
    if (req.method !== 'POST') {
      return Response.json(emptyResp, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { hostname, client_id, cpu_usage_pct, memory_usage_pct, performance_collected_at, update_capable } = await req.json();

    if (!hostname || !client_id) {
      return Response.json(emptyResp, { status: 200 });
    }

    const existing = await base44.asServiceRole.entities.Asset.filter({ client_id, hostname });

    if (!existing || existing.length === 0) {
      return Response.json(emptyResp, { status: 200 });
    }

    const asset = existing[0];
    const now = new Date().toISOString();
    const forceUpdate = asset.force_agent_update === true;
    const autoUpdateNeeded = PUSH_AUTO_UPDATE && isVersionOlder(asset.agent_version, LATEST_AGENT_VERSION);
    const leaseUntil = new Date(asset.agent_update_lease_until || 0).getTime();
    const leaseActive = asset.agent_update_target_version === LATEST_AGENT_VERSION && leaseUntil > Date.now();
    const previousAttemptExpired = autoUpdateNeeded
      && asset.agent_update_target_version === LATEST_AGENT_VERSION
      && Number.isFinite(leaseUntil)
      && leaseUntil > 0
      && leaseUntil <= Date.now();
    // A resposta de versão não é consumível: monitores auxiliares também consultam este
    // endpoint e podem ignorá-la. Entregamos a versão em todas as consultas aptas enquanto
    // o ativo estiver desatualizado; o agente possui mutex e throttle locais contra concorrência.
    // Clientes legados não enviam update_capable e continuam aptos por compatibilidade.
    const canInstallUpdate = update_capable !== false;
    const versionFlag = canInstallUpdate && (forceUpdate || autoUpdateNeeded) ? LATEST_AGENT_VERSION : null;

    console.log(`[CHECK_REFRESH] host=${hostname} asset_id=${asset.id} agent_version=${asset.agent_version} push_version=${versionFlag} refresh=${asset.refresh_requested} pending=${JSON.stringify(asset.pending_uninstalls)} removal=${asset.removal_requested}`);

    if (asset.removal_requested) {
      await base44.asServiceRole.entities.Asset.bulkUpdate([
        { id: asset.id, last_seen_at: now, status: 'online' }
      ]);
      return Response.json({ refresh: false, removal: true, pending_uninstalls: [], screenshot_requested: false, activity_monitoring_enabled: false, latest_agent_version: versionFlag }, { status: 200 });
    }

    const queuedUninstalls = Array.isArray(asset.pending_uninstalls) ? asset.pending_uninstalls : [];
    // Atualização do agente tem prioridade sobre remoções de software. Clientes antigos podem
    // ficar presos indefinidamente em um desinstalador e nunca alcançar o auto-update; a fila
    // permanece salva no ativo e volta a ser entregue após a confirmação da versão atual.
    const pending = autoUpdateNeeded || forceUpdate ? [] : queuedUninstalls;
    const hasRefresh = asset.refresh_requested;
    const activityEnabled = asset.activity_monitoring_enabled !== false;

    // Manter a captura pendente ate o monitor confirmar o upload.
    const hasScreenshot = asset.screenshot_requested === true;

    // Use bulkUpdate to force boolean false to persist (update/updateMany may skip falsy values from unauth requests)
    const bulkRecord: Record<string, unknown> = {
      id: asset.id,
      last_seen_at: now,
      status: 'online',
    };
    if (typeof cpu_usage_pct === 'number' && Number.isFinite(cpu_usage_pct)) {
      bulkRecord.cpu_usage_pct = Math.max(0, Math.min(100, cpu_usage_pct));
    }
    if (typeof memory_usage_pct === 'number' && Number.isFinite(memory_usage_pct)) {
      bulkRecord.memory_usage_pct = Math.max(0, Math.min(100, memory_usage_pct));
    }
    if (performance_collected_at) {
      bulkRecord.performance_collected_at = performance_collected_at;
    }

    if (hasRefresh) {
      bulkRecord.refresh_requested = false;
    }

    // Limpar flag de update forcado (ja foi comunicada ao agente nesta resposta)
    if (forceUpdate) {
      bulkRecord.force_agent_update = false;
    }

    if (versionFlag && (forceUpdate || !leaseActive)) {
      bulkRecord.agent_update_target_version = LATEST_AGENT_VERSION;
      bulkRecord.agent_update_lease_until = new Date(Date.now() + UPDATE_LEASE_MS).toISOString();
      bulkRecord.agent_update_status = 'pending';
      bulkRecord.agent_update_attempts = (Number(asset.agent_update_attempts) || 0) + 1;
      bulkRecord.agent_update_last_requested_at = now;
      bulkRecord.agent_update_last_error = previousAttemptExpired
        ? 'A tentativa anterior não foi confirmada; uma nova tentativa foi enviada.'
        : '';
    }

    await base44.asServiceRole.entities.Asset.bulkUpdate([bulkRecord]);
    console.log(`[CHECK_REFRESH] bulkUpdate done: record=${JSON.stringify(bulkRecord)}`);

    if (pending.length > 0 || hasRefresh) {
      return Response.json({
        refresh: hasRefresh,
        removal: false,
        pending_uninstalls: pending.map(p => p.name || p),
        screenshot_requested: hasScreenshot,
        activity_monitoring_enabled: activityEnabled,
        latest_agent_version: versionFlag,
        force_update: forceUpdate,
      }, { status: 200 });
    }

    return Response.json({ refresh: false, removal: false, pending_uninstalls: [], screenshot_requested: hasScreenshot, activity_monitoring_enabled: activityEnabled, latest_agent_version: versionFlag, force_update: forceUpdate }, { status: 200 });
  } catch (error) {
    return Response.json({ ...emptyResp, error: error.message }, { status: 200 });
  }
});