import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const LATEST_AGENT_VERSION = "3.14.0";
// Temporarily disabled to prevent broken v3.13.0 auto-update from interfering with refresh
const PUSH_AUTO_UPDATE = false;

Deno.serve(async (req) => {
  const versionFlag = PUSH_AUTO_UPDATE ? LATEST_AGENT_VERSION : null;
  const emptyResp = { refresh: false, removal: false, pending_uninstalls: [], screenshot_requested: false, activity_monitoring_enabled: false, latest_agent_version: versionFlag };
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

    console.log(`[CHECK_REFRESH] host=${hostname} asset_id=${asset.id} refresh=${asset.refresh_requested} pending=${JSON.stringify(asset.pending_uninstalls)} removal=${asset.removal_requested}`);

    if (asset.removal_requested) {
      await base44.asServiceRole.entities.Asset.updateMany(
        { id: asset.id },
        { $set: { last_seen_at: now, status: 'online' } }
      );
      return Response.json({ refresh: false, removal: true, pending_uninstalls: [], screenshot_requested: false, activity_monitoring_enabled: false, latest_agent_version: versionFlag }, { status: 200 });
    }

    const pending = Array.isArray(asset.pending_uninstalls) ? asset.pending_uninstalls : [];
    const hasRefresh = asset.refresh_requested;
    const hasScreenshot = asset.screenshot_requested;
    const activityEnabled = asset.activity_monitoring_enabled !== false;

    // Use updateMany with $set to force boolean false to persist (update() may skip falsy values)
    const setFields: Record<string, unknown> = {
      last_seen_at: now,
      status: 'online',
    };

    if (pending.length > 0 || hasRefresh) {
      setFields.refresh_requested = false;
      setFields.pending_uninstalls = [];
    }

    const updateResult = await base44.asServiceRole.entities.Asset.updateMany(
      { id: asset.id },
      { $set: setFields }
    );
    console.log(`[CHECK_REFRESH] updateMany result=${JSON.stringify(updateResult)} set=${JSON.stringify(setFields)}`);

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

    return Response.json({ refresh: false, removal: false, pending_uninstalls: [], screenshot_requested: hasScreenshot, activity_monitoring_enabled: activityEnabled, latest_agent_version: versionFlag }, { status: 200 });
  } catch (error) {
    return Response.json({ ...emptyResp, error: error.message }, { status: 200 });
  }
});