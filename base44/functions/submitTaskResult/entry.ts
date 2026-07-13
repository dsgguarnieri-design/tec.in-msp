import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { task_id, result } = await req.json();

    if (!task_id) {
      return Response.json({ success: false, error: 'task_id é obrigatório' }, { status: 200 });
    }

    const now = new Date().toISOString();
    const status = result?.success === false ? 'failed' : 'completed';

    await base44.asServiceRole.entities.AssetTask.update(task_id, {
      status,
      result: result || {},
      executed_at: now,
    });

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});