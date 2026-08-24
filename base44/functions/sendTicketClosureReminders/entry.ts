import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const FIRST_REMINDER_AFTER_MS = 24 * 60 * 60 * 1000;
const REPEAT_REMINDER_EVERY_MS = 12 * 60 * 60 * 1000;
const SYSTEM_EMAIL = 'lembretes@sentix.local';

function normalizeEmail(value: unknown) {
  return String(value || '').trim().toLowerCase();
}

function toTimestamp(value: unknown) {
  const timestamp = new Date(String(value || '')).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function isAutomaticTicket(ticket: any) {
  const ticketNumber = String(ticket?.ticket_number || '').replace(/^#/, '');
  const subject = String(ticket?.subject || '');
  return ticket?.source === 'agent_alert'
    || Boolean(ticket?.alert_rule_key)
    || Boolean(ticket?.alert_fingerprint)
    || /^AUTO-/i.test(ticketNumber)
    || /^\[Autom[aá]tico\]/i.test(subject);
}

async function getServiceCompletedAt(base44: any, ticket: any) {
  const explicitTimestamp = toTimestamp(ticket.service_completed_at);
  if (explicitTimestamp) return explicitTimestamp;

  const history = await base44.asServiceRole.entities.TicketHistory.filter(
    { ticket_id: ticket.id },
    '-created_date',
    50
  ).catch(() => []);

  const completionEntry = (history || []).find((entry: any) => (
    entry.field === 'status' && entry.new_value === 'service_completed'
  ));
  const historyTimestamp = toTimestamp(completionEntry?.created_date);
  if (historyTimestamp) return historyTimestamp;

  return toTimestamp(ticket.updated_date) || toTimestamp(ticket.created_date);
}

function buildTicketUrl(ticket: any) {
  const baseUrl = 'https://tecinmsp.com.br';
  if (ticket?.client_id && ticket?.id) {
    return `${baseUrl}/intranet/clientes/${ticket.client_id}?ticket=${ticket.id}`;
  }
  if (ticket?.client_id) {
    return `${baseUrl}/intranet/clientes/${ticket.client_id}`;
  }
  return baseUrl;
}

function buildEmail(ticket: any, elapsedMs: number, reminderCount: number) {
  const elapsedHours = Math.max(24, Math.floor(elapsedMs / (60 * 60 * 1000)));
  const ticketNumber = ticket.ticket_number || ticket.id || 'Sem número';
  const requesterName = ticket.opened_by_name || 'Cliente';
  const ticketUrl = buildTicketUrl(ticket);

  return {
    subject: `[${ticketNumber}] Lembrete: confirme o fechamento do chamado`,
    body: [
      `Olá, ${requesterName}.`,
      '',
      `O serviço do chamado ${ticketNumber} foi concluído há aproximadamente ${elapsedHours} hora(s), mas o chamado ainda aguarda sua confirmação de fechamento.`,
      '',
      `Assunto: ${ticket.subject || 'Não informado'}`,
      'Status atual: Serviço Concluído',
      '',
      'Por favor, acesse o painel Sentix AI, revise o atendimento e feche o chamado. A avaliação é opcional.',
      'Se o problema continuar, utilize a opção de reabrir o chamado para que nossa equipe dê continuidade.',
      '',
      `Acesse o chamado diretamente pelo link:`,
      ticketUrl,
      '',
      `Este é o lembrete ${reminderCount}. Enquanto o chamado permanecer pendente, um novo aviso será enviado a cada 12 horas.`,
      '',
      '— Equipe TEC.IN MSP',
    ].join('\n'),
  };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const now = Date.now();
    const tickets = await base44.asServiceRole.entities.SupportTicket.filter(
      { status: 'service_completed', is_demo: { $ne: true } },
      '-updated_date',
      500
    );

    let checked = 0;
    let sent = 0;
    let skipped = 0;
    const errors: Array<{ ticket_id: string; error: string }> = [];

    for (const ticket of tickets || []) {
      checked += 1;

      if (ticket?.is_demo === true) {
        skipped += 1;
        continue;
      }

      if (isAutomaticTicket(ticket)) {
        skipped += 1;
        continue;
      }

      const requesterEmail = normalizeEmail(ticket.opened_by_email);
      if (!requesterEmail || !requesterEmail.includes('@')) {
        skipped += 1;
        continue;
      }

      const completedAt = await getServiceCompletedAt(base44, ticket);
      if (!completedAt) {
        skipped += 1;
        continue;
      }

      const elapsedSinceCompletion = now - completedAt;
      if (elapsedSinceCompletion < FIRST_REMINDER_AFTER_MS) {
        if (!ticket.service_completed_at) {
          await base44.asServiceRole.entities.SupportTicket.update(ticket.id, {
            service_completed_at: new Date(completedAt).toISOString(),
          }).catch(() => null);
        }
        skipped += 1;
        continue;
      }

      const lastSentAt = toTimestamp(ticket.closure_reminder_last_sent_at);
      if (lastSentAt && (now - lastSentAt) < REPEAT_REMINDER_EVERY_MS) {
        skipped += 1;
        continue;
      }

      const reminderCount = Number(ticket.closure_reminder_count || 0) + 1;
      const ticketNumber = ticket.ticket_number || ticket.id || '';
      const reminderDescription = `O serviço do chamado ${ticketNumber} está concluído e aguarda sua confirmação. Revise o atendimento e feche o chamado; a avaliação é opcional.`;
      const email = buildEmail(ticket, elapsedSinceCompletion, reminderCount);

      try {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: requesterEmail,
          subject: email.subject,
          body: email.body,
        });

        await base44.asServiceRole.entities.TicketHistory.create({
          ticket_id: ticket.id,
          ticket_number: ticketNumber,
          action: 'closure_reminder',
          field: 'status',
          old_value: 'service_completed',
          new_value: 'service_completed',
          description: reminderDescription,
          user_name: 'Sentix AI',
          user_email: SYSTEM_EMAIL,
          requester_email: requesterEmail,
          user_role: 'system',
          shared_with: [],
        });

        await base44.asServiceRole.entities.SupportTicket.update(ticket.id, {
          service_completed_at: new Date(completedAt).toISOString(),
          closure_reminder_last_sent_at: new Date(now).toISOString(),
          closure_reminder_count: reminderCount,
          unread_count_client: Number(ticket.unread_count_client || 0) + 1,
        });

        sent += 1;
      } catch (error) {
        errors.push({
          ticket_id: ticket.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return Response.json({
      success: errors.length === 0,
      checked,
      sent,
      skipped,
      errors,
    }, { status: 200 });
  } catch (error) {
    return Response.json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }, { status: 200 });
  }
});
