import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ success: false, error: 'Unauthorized' }, { status: 403 });
    }
    if (!(user.role === 'admin' || user.permissions?.['agent.use'] === true)) {
      return Response.json({ success: false, error: 'Permissão agent.use necessária' }, { status: 403 });
    }

    const { asset_id, power_action } = await req.json();

    if (!asset_id || !power_action) {
      return Response.json({ success: false, error: 'asset_id e power_action são obrigatórios' }, { status: 400 });
    }

    if (!['shutdown', 'restart', 'lock'].includes(power_action)) {
      return Response.json({ success: false, error: 'power_action inválida' }, { status: 400 });
    }

    // Buscar o ativo para obter o hostname
    const asset = await base44.asServiceRole.entities.Asset.get(asset_id);
    if (!asset) {
      return Response.json({ success: false, error: 'Ativo não encontrado' }, { status: 404 });
    }

    const assetTask = await base44.asServiceRole.entities.AssetTask.create({
      asset_id,
      hostname: asset.hostname,
      task_type: 'power_command',
      parameters: {
        power_action,
      },
      requested_by: user.email,
    });

    return Response.json({ success: true, task_id: assetTask.id });
  } catch (error) {
    console.error('Error sending power command:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
});