import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

const uniqueEmails = (values) => Array.from(new Set(
  (values || []).map(normalizeEmail).filter(Boolean)
)).sort();

const sameEmails = (left, right) => {
  const a = uniqueEmails(left);
  const b = uniqueEmails(right);
  return a.length === b.length && a.every((value, index) => value === b[index]);
};

async function bulkUpdateInChunks(entity, updates, chunkSize = 100) {
  for (let index = 0; index < updates.length; index += chunkSize) {
    await entity.bulkUpdate(updates.slice(index, index + chunkSize));
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);

    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Acesso restrito a administradores.' }, { status: 403 });
    }

    const [users, clients, tickets, messages, history] = await Promise.all([
      base44.asServiceRole.entities.User.list('-created_date', 2000),
      base44.asServiceRole.entities.Client.list('-updated_date', 5000),
      base44.asServiceRole.entities.SupportTicket.list('-created_date', 10000),
      base44.asServiceRole.entities.TicketMessage.list('-created_date', 10000),
      base44.asServiceRole.entities.TicketHistory.list('-created_date', 10000),
    ]);

    const gestores = users
      .filter((listedUser) => listedUser.role === 'gestor')
      .map((listedUser) => ({ ...listedUser, normalizedEmail: normalizeEmail(listedUser.email) }))
      .filter((listedUser) => listedUser.normalizedEmail);

    const managersByClient = new Map();
    for (const client of clients) {
      const companyEmails = new Set(uniqueEmails([
        client.email,
        ...(client.shared_with || []),
      ]));
      managersByClient.set(
        client.id,
        uniqueEmails(
          gestores
            .filter((gestor) => companyEmails.has(gestor.normalizedEmail))
            .map((gestor) => gestor.normalizedEmail)
        )
      );
    }

    const ticketById = new Map(tickets.map((ticket) => [ticket.id, ticket]));
    const ticketUpdates = [];
    const messageUpdates = [];
    const historyUpdates = [];

    for (const ticket of tickets) {
      const managerEmails = managersByClient.get(ticket.client_id) || [];
      if (!sameEmails(ticket.shared_with, managerEmails)) {
        ticketUpdates.push({ id: ticket.id, shared_with: managerEmails });
      }
    }

    for (const message of messages) {
      const ticket = ticketById.get(message.ticket_id);
      if (!ticket) continue;
      const managerEmails = managersByClient.get(ticket.client_id) || [];
      const requesterEmail = normalizeEmail(ticket.opened_by_email);
      const desiredAudience = message.is_internal
        ? []
        : uniqueEmails([...managerEmails, requesterEmail]);
      if (!sameEmails(message.shared_with, desiredAudience) || normalizeEmail(message.requester_email) !== requesterEmail) {
        messageUpdates.push({ id: message.id, shared_with: desiredAudience, requester_email: requesterEmail });
      }
    }

    for (const entry of history) {
      const ticket = ticketById.get(entry.ticket_id);
      if (!ticket) continue;
      const managerEmails = managersByClient.get(ticket.client_id) || [];
      const requesterEmail = normalizeEmail(ticket.opened_by_email);
      const desiredAudience = uniqueEmails([...managerEmails, requesterEmail]);
      if (!sameEmails(entry.shared_with, desiredAudience) || normalizeEmail(entry.requester_email) !== requesterEmail) {
        historyUpdates.push({ id: entry.id, shared_with: desiredAudience, requester_email: requesterEmail });
      }
    }

    await bulkUpdateInChunks(base44.asServiceRole.entities.SupportTicket, ticketUpdates);
    await bulkUpdateInChunks(base44.asServiceRole.entities.TicketMessage, messageUpdates);
    await bulkUpdateInChunks(base44.asServiceRole.entities.TicketHistory, historyUpdates);

    return Response.json({
      success: true,
      updated: {
        tickets: ticketUpdates.length,
        messages: messageUpdates.length,
        history: historyUpdates.length,
      },
    });
  } catch (error) {
    console.error('Falha ao corrigir acesso aos chamados:', error);
    return Response.json({ success: false, error: error.message || 'Falha ao corrigir permissões.' }, { status: 500 });
  }
});
