import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 });

    const accessLogs = await base44.asServiceRole.entities.AuditLog.filter(
      { entity_type: 'User', entity_id: user.id },
      '-created_date',
      50
    );
    const latestAccessChange = accessLogs.find(log => (
      log.action === 'user_access_blocked' || log.action === 'user_access_unblocked'
    ));

    return Response.json({ blocked: latestAccessChange?.action === 'user_access_blocked' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
