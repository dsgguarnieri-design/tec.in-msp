import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });

    const users = await base44.asServiceRole.entities.User.list();
    return Response.json({ users: users.map(u => ({
      id: u.id,
      email: u.email,
      role: u.role,
      full_name: u.full_name,
      display_name: u.display_name,
      disabled: Boolean(u.disabled),
      created_date: u.created_date
    })) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
