import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    let email = '';
    let userId = '';

    // Security: only trust the authenticated user's identity — never accept email from request body
    try {
      const user = await base44.auth.me();
      if (user) {
        email = (user.email || '').trim().toLowerCase();
        userId = user.id;
      }
    } catch (_) { /* token not yet valid */ }

    if (!email) {
      return Response.json({ error: 'Autenticacao necessaria. Faca login para aplicar o convite.' }, { status: 401 });
    }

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

    const targetRole = invite.role;

    // Encontrar o usuário por e-mail se ainda não temos o ID
    if (!userId) {
      const users = await base44.asServiceRole.entities.User.filter({ email });
      if (users.length > 0) {
        userId = users[0].id;
      }
    }

    if (!userId) {
      return Response.json({ success: true, applied: false, reason: 'user_not_found' });
    }

    // Security: verify the invitation was genuinely created by an admin
    // This prevents privilege escalation via forged invitations
    if (!invite.created_by_id) {
      return Response.json({ success: true, applied: false, reason: 'invalid_invite' });
    }
    const inviter = await base44.asServiceRole.entities.User
      .get(invite.created_by_id).catch(() => null);
    if (!inviter || inviter.role !== 'admin') {
      return Response.json({ success: true, applied: false, reason: 'invalid_invite' });
    }

    // Aplica o role definido no convite
    if (targetRole && ['admin', 'gestor', 'user'].includes(targetRole)) {
      await base44.asServiceRole.entities.User.update(userId, { role: targetRole });
    }

    // Compartilha a empresa (e ativos/documentos/notas vinculados) com o usuário
    if (invite.client_id) {
      const clients = await base44.asServiceRole.entities.Client.filter({ id: invite.client_id });
      if (clients.length > 0) {
        const client = clients[0];
        const sharedWith = client.shared_with || [];
        if (!sharedWith.includes(email)) {
          sharedWith.push(email);
          await base44.asServiceRole.entities.Client.update(client.id, { shared_with: sharedWith });

          // Espelhar shared_with em documentos, notas e ativos da empresa
          const docs = await base44.asServiceRole.entities.ClientDocument.filter({ client_id: client.id }, "-created_date", 200);
          if (docs.length > 0) {
            await base44.asServiceRole.entities.ClientDocument.bulkUpdate(
              docs.map((d) => ({ id: d.id, shared_with: sharedWith }))
            );
          }

          const notes = await base44.asServiceRole.entities.ClientNote.filter({ client_id: client.id }, "-created_date", 200);
          if (notes.length > 0) {
            await base44.asServiceRole.entities.ClientNote.bulkUpdate(
              notes.map((n) => ({ id: n.id, shared_with: sharedWith }))
            );
          }

          const assets = await base44.asServiceRole.entities.Asset.filter({ client_id: client.id }, "-created_date", 500);
          if (assets.length > 0) {
            await base44.asServiceRole.entities.Asset.bulkUpdate(
              assets.map((a) => ({ id: a.id, shared_with: sharedWith }))
            );
          }
        }
      }
    }

    // Marca o convite como usado
    await base44.asServiceRole.entities.InvitedEmail.update(invite.id, { used: true });

    return Response.json({
      success: true,
      applied: true,
      role: targetRole || 'user'
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});