import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 });

    const email = (user.email || '').trim().toLowerCase();
    if (!email) return Response.json({ error: 'E-mail não encontrado' }, { status: 400 });

    // Busca o convite ativo para este e-mail
    const invited = await base44.asServiceRole.entities.InvitedEmail.filter(
      { email },
      "-created_date",
      1
    );

    if (invited.length === 0) {
      return Response.json({ success: true, applied: false, reason: 'no_invite' });
    }

    const invite = invited[0];

    // Se o convite já foi usado, não faz nada
    if (invite.used === true) {
      return Response.json({ success: true, applied: false, reason: 'already_used' });
    }

    // Se o role do convite for diferente do role atual do usuário, aplica o upgrade
    const targetRole = invite.role;
    const currentRole = user.role || 'user';

    if (targetRole && targetRole !== currentRole && ['admin', 'gestor', 'user'].includes(targetRole)) {
      await base44.asServiceRole.entities.User.update(user.id, { role: targetRole });
    }

    // Marca o convite como usado
    await base44.asServiceRole.entities.InvitedEmail.update(invite.id, { used: true });

    return Response.json({
      success: true,
      applied: true,
      role: targetRole || currentRole
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});