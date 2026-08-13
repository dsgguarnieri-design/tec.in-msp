import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 });
    // Admin sempre; demais perfis só se receberem override explicito de users.read
    const perms = (user as any).permissions || {};
    if (user.role !== 'admin' && perms['users.read'] !== true) {
      return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });
    }

    const users = await base44.asServiceRole.entities.User.list();
    const accessLogs = await base44.asServiceRole.entities.AuditLog.filter(
      { entity_type: 'User' },
      '-created_date',
      1000
    );
    const accessByUserId = new Map();
    for (const log of accessLogs) {
      if (
        !accessByUserId.has(log.entity_id) &&
        (log.action === 'user_access_blocked' || log.action === 'user_access_unblocked')
      ) {
        accessByUserId.set(log.entity_id, log.action);
      }
    }
    return Response.json({ users: users.map(u => ({
      id: u.id,
      email: u.email,
      role: u.role,
      full_name: u.full_name,
      display_name: u.display_name,
      permissions: u.permissions || {},
      disabled: accessByUserId.get(u.id) === 'user_access_blocked',
      created_date: u.created_date
    })) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});