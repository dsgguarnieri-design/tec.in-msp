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

    const { userId, display_name, role, disabled } = await req.json();
    if (!userId) return Response.json({ error: 'ID do usuário é obrigatório' }, { status: 400 });

    if (disabled === true && userId === user.id) {
      return Response.json({ error: 'Voce nao pode bloquear a propria conta' }, { status: 400 });
    }

    const updateData = {};
    if (typeof display_name === 'string' && display_name.trim().length > 0) {
      updateData.display_name = display_name.trim();
    }
    if (role && ['admin', 'gestor', 'user'].includes(role)) {
      updateData.role = role;
    }
    if (typeof disabled === 'boolean') {
      updateData.disabled = disabled;
    }

    if (Object.keys(updateData).length === 0) {
      return Response.json({ error: 'Nenhum campo válido para atualizar' }, { status: 400 });
    }

    const updated = await base44.asServiceRole.entities.User.update(userId, updateData);

    if (typeof disabled === 'boolean' && Boolean(updated.disabled) !== disabled) {
      return Response.json({ error: 'O status da conta nao foi persistido. Publique novamente esta funcao no Base44.' }, { status: 500 });
    }

    return Response.json({ success: true, user: { id: updated.id, email: updated.email, role: updated.role, full_name: updated.full_name, display_name: updated.display_name, disabled: Boolean(updated.disabled) } });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
