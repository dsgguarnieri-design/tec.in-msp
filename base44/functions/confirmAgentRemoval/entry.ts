import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { hostname, client_id } = await req.json();

    if (!hostname || !client_id) {
      return Response.json({ success: false }, { status: 200 });
    }

    const existing = await base44.asServiceRole.entities.Asset.filter({ client_id, hostname });

    if (!existing || existing.length === 0) {
      return Response.json({ success: true, already_removed: true }, { status: 200 });
    }

    const asset = existing[0];

    // Security: only allow removal if an admin has explicitly authorized it via removal_requested flag
    if (!asset.removal_requested) {
      return Response.json({ success: false, error: 'Remocao nao autorizada' }, { status: 200 });
    }

    await base44.asServiceRole.entities.AssetMaintenance.deleteMany({ asset_id: asset.id }).catch(() => {});
    await base44.asServiceRole.entities.Asset.delete(asset.id);

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});