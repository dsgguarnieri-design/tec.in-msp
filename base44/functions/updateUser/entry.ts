import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });

    const { userId, display_name, role } = await req.json();
    if (!userId) return Response.json({ error: 'ID do usuário é obrigatório' }, { status: 400 });

    const updateData = {};
    if (typeof display_name === 'string' && display_name.trim().length > 0) {
      updateData.display_name = display_name.trim();
    }
    if (role && ['admin', 'gestor', 'user'].includes(role)) {
      updateData.role = role;
    }

    if (Object.keys(updateData).length === 0) {
      return Response.json({ error: 'Nenhum campo válido para atualizar' }, { status: 400 });
    }

    const updated = await base44.asServiceRole.entities.User.update(userId, updateData);
    return Response.json({ success: true, user: { id: updated.id, email: updated.email, role: updated.role, full_name: updated.full_name, display_name: updated.display_name } });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});