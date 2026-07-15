import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const EXTERNAL_URL = 'https://app.base44.com/api/agents/6a4d89288dd55d4cb8d5d419/functions/sendTicketEmail';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);

    const body = await req.json();
    const { event, ticket_data, field, old_value, new_value, author_name, content, counter_field } = body;

    if (!event) {
      return Response.json({ success: false, error: 'event é obrigatório' }, { status: 200 });
    }

    // Increment unread counter using service role (bypasses RLS)
    if (ticket_data?.ticket_id && counter_field) {
      try {
        const ticket = await base44.asServiceRole.entities.SupportTicket.get(ticket_data.ticket_id);
        if (ticket) {
          const currentCount = ticket[counter_field] || 0;
          await base44.asServiceRole.entities.SupportTicket.update(ticket_data.ticket_id, { [counter_field]: currentCount + 1 });
        }
      } catch (e) {
        console.error('Failed to increment unread counter:', e.message);
      }
    }

    const payload = {
      event,
      ticket_data: ticket_data || null,
      field: field || null,
      old_value: old_value || null,
      new_value: new_value || null,
      author_name: author_name || null,
      content: content || null,
      triggered_by: user ? { name: user.full_name, email: user.email, role: user.role } : null,
      timestamp: new Date().toISOString(),
    };

    try {
      const response = await fetch(EXTERNAL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.error('External email API returned:', response.status);
      }
    } catch (e) {
      console.error('Failed to call external email API:', e.message);
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});