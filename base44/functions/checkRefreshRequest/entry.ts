import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const LATEST_AGENT_VERSION = "3.22.0";
const PUSH_AUTO_UPDATE = false;

Deno.serve(async (req) => {
  const emptyResp = { refresh: false, removal: false, pending_uninstalls: [], screenshot_requested: false, activity_monitoring_enabled: false, latest_agent_version: null };
  try {
    if (req.method !== 'POST') {
      return Response.json(emptyResp, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { hostname, client_id } = await req.json();

    if (!hostname || !client_id) {
      return Response.json(emptyResp, { status: 200 });
    }

    const existing = await base44.asServiceRole.entities.Asset.filter({ client_id, hostname });

    if (!existing || existing.length === 0) {
      return Response.json(emptyResp, { status: 200 });
    }

    const asset = existing[0];
    const now = new Date().toISOString();
    const versionFlag = (PUSH_AUTO_UPDATE && asset.agent_version !== LATEST_AGENT_VERSION) ? LATEST_AGENT_VERSION : null;

    console.log(`[CHECK_REFRESH] host=${hostname} asset_id=${asset.id} agent_version=${asset.agent_version} push_version=${versionFlag} refresh=${asset.refresh_requested} pending=${JSON.stringify(asset.pending_uninstalls)} removal=${asset.removal_requested}`);

    if (asset.removal_requested) {
      await base44.asServiceRole.entities.Asset.bulkUpdate([
        { id: asset.id, last_seen_at: now, status: 'online' }
      ]);
      return Response.json({ refresh: false, removal: true, pending_uninstalls: [], screenshot_requested: false, activity_monitoring_enabled: false, latest_agent_version: versionFlag }, { status: 200 });
    }

    const pending = Array.isArray(asset.pending_uninstalls) ? asset.pending_uninstalls : [];
    const hasRefresh = asset.refresh_requested;
    const hasScreenshot = asset.screenshot_requested;
    const activityEnabled = asset.activity_monitoring_enabled !== false;

    // Use bulkUpdate to force boolean false to persist (update/updateMany may skip falsy values from unauth requests)
    const bulkRecord: Record<string, unknown> = {
      id: asset.id,
      last_seen_at: now,
      status: 'online',
    };

    if (pending.length > 0 || hasRefresh) {
      bulkRecord.refresh_requested = false;
      bulkRecord.pending_uninstalls = [];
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
      }, { status: 200 });
    }

    const shouldRefreshForUpdate = asset.agent_version !== LATEST_AGENT_VERSION;
    return Response.json({ refresh: shouldRefreshForUpdate, removal: false, pending_uninstalls: [], screenshot_requested: hasScreenshot, activity_monitoring_enabled: activityEnabled, latest_agent_version: versionFlag }, { status: 200 });
  } catch (error) {
    return Response.json({ ...emptyResp, error: error.message }, { status: 200 });
  }
});