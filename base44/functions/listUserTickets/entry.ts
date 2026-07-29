import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);

    const { userEmail } = await req.json();

    if (!userEmail) {
      return Response.json({ success: false, error: 'E-mail e obrigatorio' }, { status: 200 });
    }

    const normalizedEmail = userEmail.toLowerCase().trim();
    const matchingUsers = await base44.asServiceRole.entities.User.filter({ email: userEmail });
    const isGestor = matchingUsers?.[0]?.role === 'gestor';

    // Usuários comuns veem apenas os próprios chamados. Somente gestores
    // podem usar o vínculo da empresa (shared_with) para listar os demais.
    const allTickets = await base44.asServiceRole.entities.SupportTicket.list('-created_date', 200);
    const userTickets = (allTickets || []).filter(t =>
      (t.opened_by_email || '').toLowerCase().trim() === normalizedEmail ||
      (isGestor && (t.shared_with || []).some(e => (e || '').toLowerCase().trim() === normalizedEmail))
    );

    // Lista todos os chamados exceto os ja fechados e avaliados (closed, resolved)
    // Inclui: open, in_progress, reopened, service_completed (aguardando avaliacao)
    const allowedStatuses = ['open', 'in_progress', 'reopened', 'service_completed'];
    const activeTickets = userTickets.filter(t =>
      allowedStatuses.includes((t.status || '').toLowerCase())
    );

    const statusLabels = {
      'open': 'Em Aberto',
      'in_progress': 'Em Atendimento',
      'service_completed': 'Atendimento Concluído',
      'reopened': 'Reaberto',
      'resolved': 'Resolvido',
      'closed': 'Fechado'
    };

    const priorityLabels = {
      'Baixa': 'Baixa',
      'Média': 'Média',
      'Alta': 'Alta',
      'Crítica': 'Crítica'
    };

    const formattedTickets = activeTickets.map(t => ({
      ticket_number: t.ticket_number || '',
      subject: t.subject || '',
      status: t.status || '',
      status_label: statusLabels[(t.status || '').toLowerCase()] || t.status || '',
      priority: t.priority || '',
      priority_label: priorityLabels[t.priority] || t.priority || '',
      category: t.category || '',
      description: t.description || '',
      created_date: t.created_date || '',
      service_type: t.service_type || '',
      assigned_technician: t.assigned_technician || '',
      satisfaction_rating: t.satisfaction_rating || null,
      opened_by_name: t.opened_by_name || ''
    }));

    return Response.json({
      success: true,
      tickets: formattedTickets,
      total: formattedTickets.length
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
