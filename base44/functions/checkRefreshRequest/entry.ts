import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ refresh: false, removal: false }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { hostname, client_id } = await req.json();

    if (!hostname || !client_id) {
      return Response.json({ refresh: false, removal: false }, { status: 200 });
    }

    const existing = await base44.asServiceRole.entities.Asset.filter({ client_id, hostname });

    if (!existing || existing.length === 0) {
      return Response.json({ refresh: false, removal: false }, { status: 200 });
    }

    const asset = existing[0];

    if (asset.removal_requested) {
      return Response.json({ refresh: false, removal: true }, { status: 200 });
    }

    if (asset.refresh_requested) {
      await base44.asServiceRole.entities.Asset.update(asset.id, { refresh_requested: false });
      return Response.json({ refresh: true, removal: false }, { status: 200 });
    }

    return Response.json({ refresh: false, removal: false }, { status: 200 });
  } catch (error) {
    return Response.json({ refresh: false, removal: false, error: error.message }, { status: 200 });
  }
});