import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

function finalizeTimer(ticket) {
  const accumulated = Number(ticket.timer_accumulated_ms || 0);
  const startedAt = ticket.timer_started_at ? new Date(ticket.timer_started_at).getTime() : null;
  const runningElapsed = ticket.timer_status === 'running' && startedAt && Number.isFinite(startedAt)
    ? Math.max(0, Date.now() - startedAt)
    : 0;
  const total = Math.max(0, accumulated + runningElapsed);
  const totalMinutes = total / 60000;
  const billableMinutes = totalMinutes <= 0
    ? 0
    : totalMinutes <= 60
      ? 60
      : Math.ceil(totalMinutes / 30) * 30;

  return {
    timer_status: 'completed',
    timer_started_at: null,
    timer_accumulated_ms: total,
    service_total_time_ms: total,
    billable_time_ms: billableMinutes * 60000,
  };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);

    const body = await req.json();
    const { ticketNumber, userEmail, resolved, feedback, rating } = body;

    if (!ticketNumber) {
      return Response.json({ success: false, error: 'O número do chamado é obrigatório.' }, { status: 200 });
    }
    if (!userEmail) {
      return Response.json({ success: false, error: 'O e-mail do solicitante é obrigatório.' }, { status: 200 });
    }
    const hasRating = rating !== undefined && rating !== null && String(rating).trim() !== '';
    const numericRating = hasRating ? Number(rating) : null;
    if (hasRating && (isNaN(numericRating) || numericRating < 1 || numericRating > 5)) {
      return Response.json({ success: false, error: 'A avaliação deve ser um número entre 1 e 5.' }, { status: 200 });
    }

    // Find the ticket by ticket_number
    const tickets = await base44.asServiceRole.entities.SupportTicket.filter({ ticket_number: ticketNumber });
    if (!tickets || tickets.length === 0) {
      return Response.json({
        success: false,
        error: 'CHAMADO NAO ENCONTRADO: Nenhum chamado com o número "' + ticketNumber + '" foi encontrado. Peca para o cliente verificar o número correto.'
      }, { status: 200 });
    }

    const ticket = tickets[0];

    // Verify the user email is associated with this ticket
    const emailNormalized = userEmail.toLowerCase().trim();
    const isOpenedByUser = (ticket.opened_by_email || '').toLowerCase().trim() === emailNormalized;
    const authenticatedEmail = (user?.email || '').toLowerCase().trim();
    const isAdmin = user?.role === 'admin';
    const isManagerWithAccess = user?.role === 'gestor' && (ticket.shared_with || [])
      .some(e => (e || '').toLowerCase().trim() === authenticatedEmail);
    const isAuthenticatedRequester = Boolean(user) &&
      authenticatedEmail === emailNormalized &&
      (ticket.opened_by_email || '').toLowerCase().trim() === authenticatedEmail;
    const isAnonymousRequester = !user && isOpenedByUser;

    if (!isAdmin && !isManagerWithAccess && !isAuthenticatedRequester && !isAnonymousRequester) {
      return Response.json({
        success: false,
        error: 'PERMISSAO NEGADA: O e-mail "' + userEmail + '" nao esta vinculado ao chamado "' + ticketNumber + '". Apenas quem abriu o chamado ou usuarios autorizados podem fecha-lo.'
      }, { status: 200 });
    }

    // Don't allow closing an already closed ticket
    if (ticket.status === 'closed') {
      return Response.json({
        success: false,
        error: 'O chamado "' + ticketNumber + '" ja esta fechado.'
      }, { status: 200 });
    }

    // Build feedback text
    let resolutionFeedback = '';
    if (resolved === true || resolved === 'true' || resolved === 'sim' || resolved === 'Sim') {
      resolutionFeedback = 'Problema resolvido. ';
    } else {
      resolutionFeedback = 'Problema nao resolvido. ';
    }
    if (feedback) {
      resolutionFeedback += feedback;
    }

    // Fechar o chamado independentemente de avaliação; nota e comentário são opcionais.
    const updated = await base44.asServiceRole.entities.SupportTicket.update(ticket.id, {
      status: 'closed',
      ...(hasRating ? { satisfaction_rating: numericRating } : {}),
      ...(resolutionFeedback.trim() ? { resolution_feedback: resolutionFeedback.trim() } : {}),
      ...(ticket.timer_status === 'completed' ? {} : finalizeTimer(ticket)),
    });

    const historyAudience = Array.from(new Set([
      ...(ticket.shared_with || []),
      ticket.opened_by_email,
    ].map(email => (email || '').toLowerCase().trim()).filter(Boolean)));

    // Log history entry
    try {
      await base44.asServiceRole.entities.TicketHistory.create({
        ticket_id: ticket.id,
        ticket_number: ticketNumber,
        action: 'status_changed',
        field: 'status',
        old_value: ticket.status || '',
        new_value: 'closed',
        description: hasRating
          ? `Chamado fechado via WhatsApp com avaliação de ${numericRating} estrela(s)`
          : 'Chamado fechado via WhatsApp sem avaliação',
        user_name: user ? (user.full_name || user.email) : (ticket.opened_by_name || userEmail),
        user_email: userEmail,
        requester_email: (ticket.opened_by_email || '').toLowerCase().trim(),
        user_role: user ? user.role : 'client',
        shared_with: historyAudience,
      });
      if (hasRating) {
        await base44.asServiceRole.entities.TicketHistory.create({
          ticket_id: ticket.id,
          ticket_number: ticketNumber,
          action: 'rating_submitted',
          field: 'satisfaction_rating',
          old_value: ticket.satisfaction_rating ? String(ticket.satisfaction_rating) : '',
          new_value: String(numericRating),
          description: `Avaliação de satisfação: ${numericRating} estrela(s)${feedback ? ' — ' + feedback : ''}`,
          user_name: user ? (user.full_name || user.email) : (ticket.opened_by_name || userEmail),
          user_email: userEmail,
          requester_email: (ticket.opened_by_email || '').toLowerCase().trim(),
          user_role: user ? user.role : 'client',
          shared_with: historyAudience,
        });
      }
    } catch (e) {
      // History logging failure should not block the main operation
    }

    return Response.json({
      success: true,
      ticket_number: ticketNumber,
      status: 'closed',
      message: hasRating
        ? 'Chamado "' + ticketNumber + '" foi fechado com avaliacao ' + numericRating + ' estrela(s).'
        : 'Chamado "' + ticketNumber + '" foi fechado sem avaliacao.'
    });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
