import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { ticketId, status } = body;

    if (!ticketId || !status) {
      return Response.json({ error: 'ticketId e status são obrigatórios' }, { status: 400 });
    }

    const validStatuses = ['open', 'in_progress', 'resolved', 'closed'];
    if (!validStatuses.includes(status)) {
      return Response.json({ error: 'Status inválido' }, { status: 400 });
    }

    // Fetch the ticket using service role to bypass RLS
    const ticket = await base44.asServiceRole.entities.SupportTicket.get(ticketId);
    if (!ticket) {
      return Response.json({ error: 'Chamado não encontrado' }, { status: 404 });
    }

    // Verify user has access: admin, creator, or in shared_with
    const isAdmin = user.role === 'admin';
    const isShared = ticket.shared_with?.includes(user.email);
    if (!isAdmin && !isShared) {
      return Response.json({ error: 'Você não tem permissão para alterar este chamado' }, { status: 403 });
    }

    // Update the ticket status using service role
    const updated = await base44.asServiceRole.entities.SupportTicket.update(ticketId, { status });

    return Response.json({ success: true, ticket: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});