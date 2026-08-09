import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const PERMISSION_KEYS = [
  'dashboard.read',
  'assets.read', 'assets.write',
  'monitoring.read',
  'backup.read', 'backup.write',
  'security.read', 'security.write',
  'clients.read', 'clients.write',
  'tickets.read', 'tickets.write', 'tickets.assign',
  'agenda.read', 'agenda.write', 'agenda.assign',
  'vault.read', 'vault.write',
  'documents.read', 'documents.write',
  'users.read', 'users.write',
  'agent.use',
  'divulgacao.read', 'divulgacao.write',
];

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });

    const { userId, display_name, role, disabled, permissions } = await req.json();
    if (!userId) return Response.json({ error: 'ID do usuario e obrigatorio' }, { status: 400 });
    if (disabled === true && userId === user.id) {
      return Response.json({ error: 'Voce nao pode bloquear a propria conta' }, { status: 400 });
    }

    const targetUser = await base44.asServiceRole.entities.User.get(userId);
    if (!targetUser) return Response.json({ error: 'Usuario nao encontrado' }, { status: 404 });

    const updateData: Record<string, any> = {};
    if (typeof display_name === 'string' && display_name.trim().length > 0) {
      updateData.display_name = display_name.trim();
    }
    if (role && ['admin', 'gestor', 'tecnico', 'user'].includes(role)) {
      updateData.role = role;
    }

    // Permissões: sanitize para chaves válidas e valores booleanos.
    // Enviar `permissions` como objeto (mesmo vazio) redefine os overrides.
    if (permissions !== undefined && permissions !== null && typeof permissions === 'object') {
      const sanitized: Record<string, boolean> = {};
      for (const key of PERMISSION_KEYS) {
        if (key in permissions && typeof permissions[key] === 'boolean') {
          sanitized[key] = permissions[key];
        }
      }
      updateData.permissions = sanitized;
    }

    if (Object.keys(updateData).length === 0 && typeof disabled !== 'boolean') {
      return Response.json({ error: 'Nenhum campo valido para atualizar' }, { status: 400 });
    }

    let updated = targetUser;
    if (Object.keys(updateData).length > 0) {
      updated = await base44.asServiceRole.entities.User.update(userId, updateData);
    }

    if (typeof disabled === 'boolean') {
      await base44.asServiceRole.entities.AuditLog.create({
        action: disabled ? 'user_access_blocked' : 'user_access_unblocked',
        entity_type: 'User',
        entity_id: userId,
        description: disabled
          ? `Acesso ao painel bloqueado para ${targetUser.email}`
          : `Acesso ao painel desbloqueado para ${targetUser.email}`,
        user_email: user.email,
        user_role: user.role,
        metadata: { target_user_email: targetUser.email }
      });
    }

    return Response.json({
      success: true,
      user: {
        id: updated.id,
        email: updated.email,
        role: updated.role,
        full_name: updated.full_name,
        display_name: updated.display_name,
        permissions: updated.permissions || {},
        disabled: Boolean(disabled)
      }
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});