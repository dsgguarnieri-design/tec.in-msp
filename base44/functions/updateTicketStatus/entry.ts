import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { ticketId, status, service_type, satisfaction_rating, resolution_feedback } = body;

    if (!ticketId) {
      return Response.json({ error: 'ticketId é obrigatório' }, { status: 400 });
    }
    if (!status && !service_type) {
      return Response.json({ error: 'status ou service_type são obrigatórios' }, { status: 400 });
    }

    if (status) {
      const validStatuses = ['open', 'in_progress', 'resolved', 'closed'];
      if (!validStatuses.includes(status)) {
        return Response.json({ error: 'Status inválido' }, { status: 400 });
      }
    }

    // service_type can only be set by admin
    if (service_type) {
      const validServiceTypes = ['local', 'remoto'];
      if (!validServiceTypes.includes(service_type)) {
        return Response.json({ error: 'Tipo de atendimento inválido' }, { status: 400 });
      }
      if (user.role !== 'admin' && user.role !== 'gestor') {
        return Response.json({ error: 'Apenas administradores podem definir o tipo de atendimento' }, { status: 403 });
      }
    }

    // Fetch the ticket using service role to bypass RLS
    const ticket = await base44.asServiceRole.entities.SupportTicket.get(ticketId);
    if (!ticket) {
      return Response.json({ error: 'Chamado não encontrado' }, { status: 404 });
    }

    // Verify user has access: admin, creator, opened_by, or in shared_with
    const isAdmin = user.role === 'admin' || user.role === 'gestor';
    const userEmail = (user.email || '').toLowerCase().trim();
    const isOpenedByUser = (ticket.opened_by_email || '').toLowerCase().trim() === userEmail;
    const isShared = (ticket.shared_with || []).some(e => (e || '').toLowerCase().trim() === userEmail);
    if (!isAdmin && !isShared && !isOpenedByUser) {
      return Response.json({ error: 'Você não tem permissão para alterar este chamado' }, { status: 403 });
    }

    // Build update object with only provided fields
    const updateData = {};
    if (status) updateData.status = status;
    if (service_type) updateData.service_type = service_type;
    if (satisfaction_rating !== undefined && satisfaction_rating !== null) {
      const r = Number(satisfaction_rating);
      if (isNaN(r) || r < 1 || r > 5) {
        return Response.json({ error: 'Avaliação deve ser entre 1 e 5' }, { status: 400 });
      }
      updateData.satisfaction_rating = r;
    }
    if (resolution_feedback) updateData.resolution_feedback = resolution_feedback;

    // Update the ticket using service role
    const updated = await base44.asServiceRole.entities.SupportTicket.update(ticketId, updateData);

    return Response.json({ success: true, ticket: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});