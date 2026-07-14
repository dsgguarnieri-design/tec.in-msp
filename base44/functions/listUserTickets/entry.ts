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

    // List recent tickets and filter by opened_by_email or shared_with
    const allTickets = await base44.asServiceRole.entities.SupportTicket.list('-created_date', 200);
    const userTickets = (allTickets || []).filter(t =>
      (t.opened_by_email || '').toLowerCase().trim() === normalizedEmail ||
      (t.shared_with || []).some(e => (e || '').toLowerCase().trim() === normalizedEmail)
    );

    const formattedTickets = userTickets.map(t => ({
      ticket_number: t.ticket_number || '',
      subject: t.subject || '',
      status: t.status || '',
      priority: t.priority || '',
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
      tickets: formattedTickets
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});