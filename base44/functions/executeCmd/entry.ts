import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Unauthorized' }, { status: 403 });
    }

    const { asset_id, command } = await req.json();

    if (!asset_id || !command) {
      return Response.json({ success: false, error: 'asset_id e command são obrigatórios' }, { status: 400 });
    }

    // Create an AssetTask to be picked up by the agent
    const assetTask = await base44.entities.AssetTask.create({
      asset_id,
      task_type: 'execute_cmd',
      parameters: {
        command,
      },
      requested_by: user.email,
    });

    return Response.json({ success: true, task_id: assetTask.id });
  } catch (error) {
    console.error('Error executing command:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
});
