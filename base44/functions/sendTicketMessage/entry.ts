import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);

    if (!user) {
      return Response.json({ success: false, error: 'Usuário não autenticado.' }, { status: 401 });
    }

    const body = await req.json();
    const ticketId = String(body.ticketId || '').trim();
    const content = String(body.content || '').trim();
    const requestedInternal = body.is_internal === true;
    const attachments = Array.isArray(body.attachments)
      ? body.attachments
          .filter(item => item && typeof item.file_url === 'string' && item.file_url.trim())
          .slice(0, 10)
          .map(item => ({
            file_url: item.file_url.trim(),
            file_name: String(item.file_name || 'Anexo').slice(0, 255),
            file_type: String(item.file_type || 'application/octet-stream').slice(0, 150),
          }))
      : [];

    if (!ticketId) {
      return Response.json({ success: false, error: 'Chamado não informado.' }, { status: 400 });
    }
    if (!content && attachments.length === 0) {
      return Response.json({ success: false, error: 'Escreva uma mensagem ou adicione um anexo.' }, { status: 400 });
    }
    if (content.length > 10000) {
      return Response.json({ success: false, error: 'A mensagem excede o limite de 10.000 caracteres.' }, { status: 400 });
    }

    const ticket = await base44.asServiceRole.entities.SupportTicket.get(ticketId);
    if (!ticket) {
      return Response.json({ success: false, error: 'Chamado não encontrado.' }, { status: 404 });
    }

    const userEmail = normalizeEmail(user.email);
    const isAdmin = user.role === 'admin';
    // Técnicos fazem parte da equipe de atendimento para efeito de autoria
    // (autor_role e contadores de não lidos), mas não podem criar notas internas.
    const isStaff = isAdmin || user.role === 'gestor' || user.role === 'tecnico';
    const canPostInternal = isAdmin || user.role === 'gestor';
    const isCreator = ticket.created_by_id && ticket.created_by_id === user.id;
    const isRequester = normalizeEmail(ticket.opened_by_email) === userEmail;
    const isShared = (ticket.shared_with || []).some(email => normalizeEmail(email) === userEmail);
    const hasTicketAccess = isAdmin || isCreator || isRequester
      || ((user.role === 'gestor' || user.role === 'tecnico') && isShared);

    if (!hasTicketAccess) {
      return Response.json({ success: false, error: 'Você não tem permissão para enviar mensagens neste chamado.' }, { status: 403 });
    }
    if (requestedInternal && !canPostInternal) {
      return Response.json({ success: false, error: 'Notas internas são permitidas apenas para a equipe de atendimento.' }, { status: 403 });
    }
    if (ticket.status === 'resolved' || ticket.status === 'closed') {
      return Response.json({ success: false, error: 'Este chamado está encerrado. Reabra-o antes de enviar uma nova mensagem.' }, { status: 409 });
    }

    const sharedWith = Array.from(new Set([
      ...(ticket.shared_with || []).map(normalizeEmail),
      normalizeEmail(ticket.opened_by_email),
      userEmail,
    ].filter(Boolean)));

    const message = await base44.asServiceRole.entities.TicketMessage.create({
      ticket_id: ticket.id,
      content,
      author_name: user.full_name || user.email || 'Usuário',
      author_email: user.email || '',
      requester_email: normalizeEmail(ticket.opened_by_email),
      author_role: isStaff ? 'admin' : 'client',
      is_internal: requestedInternal,
      attachments,
      shared_with: requestedInternal ? [] : sharedWith,
    });

    const ticketUpdates: Record<string, number> = {};
    if (!requestedInternal) {
      if (isStaff) {
        ticketUpdates.unread_count_client = Number(ticket.unread_count_client || 0) + 1;
        if (isAdmin) {
          ticketUpdates.unread_count_gestor = Number(ticket.unread_count_gestor || 0) + 1;
        } else {
          ticketUpdates.unread_count_admin = Number(ticket.unread_count_admin || 0) + 1;
        }
      } else {
        ticketUpdates.unread_count_admin = Number(ticket.unread_count_admin || 0) + 1;
        ticketUpdates.unread_count_gestor = Number(ticket.unread_count_gestor || 0) + 1;
      }

      await base44.asServiceRole.entities.SupportTicket.update(ticket.id, ticketUpdates);
    }

    return Response.json({ success: true, message, ticket_updates: ticketUpdates });
  } catch (error) {
    console.error('Falha ao enviar mensagem no chamado:', error);
    return Response.json({ success: false, error: error.message || 'Não foi possível enviar a mensagem.' }, { status: 500 });
  }
});