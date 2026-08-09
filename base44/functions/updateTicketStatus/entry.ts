import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const STATUS_LABELS = {
  open: 'Aberto',
  in_progress: 'Em Andamento',
  service_completed: 'Serviço Concluído',
  reopened: 'Reaberto',
  resolved: 'Resolvido',
  closed: 'Fechado',
};

const SERVICE_TYPE_LABELS = { local: 'Atendimento Local', remoto: 'Atendimento Remoto' };
const RATING_LABELS = {
  1: 'Pessimo',
  2: 'Ruim',
  3: 'Bom',
  4: 'Otimo',
  5: 'Excelente',
};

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

async function sendRatingNotification(base44, ticket, clientRecord, user, status, rating, feedback) {
  const recipients = new Set([
    Deno.env.get('TICKET_RATING_NOTIFICATION_EMAIL') || 'douglas.guarnieri@tecinmsp.com.br',
  ]);
  const companyEmails = new Set(
    (clientRecord?.shared_with || [])
      .map(email => (email || '').toLowerCase().trim())
      .filter(Boolean)
  );

  try {
    const users = await base44.asServiceRole.entities.User.list('-created_date', 500);
    for (const listedUser of users) {
      const email = (listedUser.email || '').toLowerCase().trim();
      if (listedUser.role === 'gestor' && companyEmails.has(email)) {
        recipients.add(email);
      }
    }
  } catch (e) {
    console.error('Falha ao localizar gestores da empresa para o aviso de avaliacao:', e.message);
  }

  const ticketNumber = ticket.ticket_number || ticket.id || 'Sem numero';
  const companyName = clientRecord?.name || clientRecord?.company || 'Empresa nao identificada';
  const customerName = user.full_name || ticket.opened_by_name || user.email || 'Cliente';
  const customerEmail = user.email || ticket.opened_by_email || 'Nao informado';
  const numericRating = Number(rating);
  const ratingLabel = RATING_LABELS[numericRating] || '';
  const statusLabel = STATUS_LABELS[status] || status;

  const body = `Um cliente concluiu e avaliou um chamado na TEC.IN MSP.

CHAMADO: ${ticketNumber}
ASSUNTO: ${ticket.subject || 'Nao informado'}
EMPRESA: ${companyName}
CLIENTE: ${customerName}
E-MAIL: ${customerEmail}
STATUS FINAL: ${statusLabel}
AVALIACAO: ${numericRating} estrela(s)${ratingLabel ? ` - ${ratingLabel}` : ''}
COMENTARIO: ${feedback || 'Nenhum comentario informado'}

---
Acesse o Painel de Chamados para consultar o historico completo.
`;

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'TEC.IN MSP <noreply@tecinmsp.com.br>',
      to: Array.from(recipients),
      subject: `[${ticketNumber}] Avaliacao recebida: ${numericRating} estrela(s) - ${companyName}`,
      text: body,
    }),
  });

  if (!response.ok) {
    throw new Error(`Falha ao enviar aviso de avaliacao: ${response.status} ${await response.text()}`);
  }
}

function buildClientMessage(ticket, newStatus, newServiceType, changesSummary) {
  const ticketNumber = ticket.ticket_number || '';
  const subject = ticket.subject || '';
  const currentStatusLabel = STATUS_LABELS[newStatus] || newStatus || '—';

  // Status-specific contextualized messages
  const statusMessages = {
    open: 'Seu chamado foi registrado e esta na fila de atendimento da equipe TEC.IN MSP. Aguarde o inicio do atendimento.',
    in_progress: 'Nosso tecnico iniciou o atendimento do seu chamado. Em breve voce recebera mais informacoes sobre o andamento do servico. Caso precise interagir, utilize o painel do cliente ou o aplicativo mobile.',
    service_completed: 'O servico solicitado foi concluido pelo nosso tecnico. Por favor, acesse o painel do cliente ou o aplicativo mobile para revisar e confirmar se a solucao atendeu as suas necessidades. Se tudo estiver correto, finalize o atendimento; caso contrario, voce pode reabrir o chamado.',
    reopened: 'Seu chamado foi reaberto. A equipe TEC.IN MSP dara continuidade ao atendimento para resolver a questao. Aguarde o proximo contato do tecnico responsavel.',
    resolved: 'Seu chamado foi marcado como resolvido. Acesse o painel do cliente ou o aplicativo mobile para avaliar a solucao (de 1 a 5 estrelas) e, se desejar, deixar um comentario. Sua avaliacao nos ajuda a melhorar continuamente.',
    closed: 'Seu chamado foi encerrado. Agradecemos a confianca na TEC.IN MSP. Caso surja uma nova necessidade, fique a vontade para abrir um novo chamado.',
  };

  // Service type specific message (if changed)
  let serviceTypeMessage = '';
  if (newServiceType === 'local') {
    serviceTypeMessage = 'O atendimento sera presencial. Nosso tecnico ira ate o seu local para realizar o servico. Aguarde a confirmacao do horario.';
  } else if (newServiceType === 'remoto') {
    serviceTypeMessage = 'O atendimento sera remoto. Nosso tecnico ira entrar em contato para realizar o suporte a distancia.';
  }

  const statusGuidance = statusMessages[newStatus] || 'Ha uma atualizacao no seu chamado. Acompanhe pelo painel do cliente ou pelo aplicativo mobile da TEC.IN MSP.';

  return `Ola,

Ha uma atualizacao no seu chamado na TEC.IN MSP.

TICKET: ${ticketNumber}
ASSUNTO: ${subject}
STATUS ATUAL: ${currentStatusLabel}

${statusGuidance}
${serviceTypeMessage}

RESUMO DAS ALTERACOES:
${changesSummary}

---
Acompanhe pelo painel do cliente (intranet) ou pelo aplicativo mobile da TEC.IN MSP.
Em caso de duvidas, responda a este e-mail ou abra um novo chamado.
`;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { ticketId, status, service_type, satisfaction_rating, resolution_feedback, assigned_technician } = body;

    if (!ticketId) {
      return Response.json({ error: 'ticketId é obrigatório' }, { status: 400 });
    }
    if (status === undefined && !service_type && assigned_technician === undefined && satisfaction_rating === undefined) {
      return Response.json({ error: 'Informe ao menos um campo para atualizar' }, { status: 400 });
    }

    // assigned_technician can only be set by admin
    if (assigned_technician !== undefined && user.role !== 'admin') {
      return Response.json({ error: 'Apenas administradores podem atribuir técnico' }, { status: 403 });
    }

    if (status) {
      const validStatuses = ['open', 'in_progress', 'service_completed', 'reopened', 'resolved', 'closed'];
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
      if (user.role !== 'admin') {
        return Response.json({ error: 'Apenas administradores podem definir o tipo de atendimento' }, { status: 403 });
      }
    }

    // Fetch the ticket using service role to bypass RLS
    const ticket = await base44.asServiceRole.entities.SupportTicket.get(ticketId);
    if (!ticket) {
      return Response.json({ error: 'Chamado não encontrado' }, { status: 404 });
    }

    // Verify user has access: admin, creator, opened_by, or in shared_with
    const isAdmin = user.role === 'admin';
    const userEmail = (user.email || '').toLowerCase().trim();
    const isOpenedByUser = (ticket.opened_by_email || '').toLowerCase().trim() === userEmail;
    const isShared = (ticket.shared_with || []).some(e => (e || '').toLowerCase().trim() === userEmail);
    const hasTicketAccess = isAdmin || isOpenedByUser || (user.role === 'gestor' && isShared);
    if (!hasTicketAccess) {
      return Response.json({ error: 'Você não tem permissão para alterar este chamado' }, { status: 403 });
    }

    const historyAudience = Array.from(new Set([
      ...(ticket.shared_with || []),
      ticket.opened_by_email,
    ].map(email => (email || '').toLowerCase().trim()).filter(Boolean)));

    // Build update object with only provided fields
    const updateData = {};
    if (status) {
      updateData.status = status;
      if (status === 'service_completed' && ticket.status !== 'service_completed') {
        updateData.service_completed_at = new Date().toISOString();
        updateData.closure_reminder_last_sent_at = null;
        updateData.closure_reminder_count = 0;
      }
      if ((status === 'resolved' || status === 'closed') && ticket.timer_status !== 'completed') {
        Object.assign(updateData, finalizeTimer(ticket));
      }
      // Ao reabrir um chamado, resetar o cronômetro para idle mas preservar o tempo acumulado
      const isReopen = ticket.status === 'resolved' || ticket.status === 'closed' || ticket.timer_status === 'completed';
      if (isReopen && (status === 'in_progress' || status === 'open' || status === 'reopened')) {
        updateData.timer_status = 'idle';
        updateData.timer_started_at = null;
        // timer_accumulated_ms é preservado para continuidade
      }
    }
    if (service_type) updateData.service_type = service_type;
    if (assigned_technician !== undefined) updateData.assigned_technician = assigned_technician || null;
    if (satisfaction_rating !== undefined && satisfaction_rating !== null) {
      const r = Number(satisfaction_rating);
      if (isNaN(r) || r < 1 || r > 5) {
        return Response.json({ error: 'Avaliação deve ser entre 1 e 5' }, { status: 400 });
      }
      updateData.satisfaction_rating = r;
    }
    if (resolution_feedback) updateData.resolution_feedback = resolution_feedback;

    // Fetch the client to get company name
    let clientRecord = null;
    if (ticket.client_id) {
      try {
        clientRecord = await base44.asServiceRole.entities.Client.get(ticket.client_id);
      } catch (e) {
        // Client fetch failure should not block the update
      }
    }

    // Update the ticket using service role
    const updated = await base44.asServiceRole.entities.SupportTicket.update(ticketId, updateData);

    // Log history entries for each change
    const historyEntries = [];
    if (status) {
      const isReopen = ticket.status === 'resolved' || ticket.status === 'closed';
      historyEntries.push({
        ticket_id: ticketId,
        ticket_number: ticket.ticket_number || '',
        action: isReopen ? 'reopened' : 'status_changed',
        field: 'status',
        old_value: ticket.status || '',
        new_value: status,
        description: `${isReopen ? 'Chamado reaberto' : 'Status alterado'} de "${STATUS_LABELS[ticket.status] || ticket.status || '—'}" para "${STATUS_LABELS[status] || status}"`,
        user_name: user.full_name || user.email || 'Sistema',
        user_email: user.email || '',
        requester_email: (ticket.opened_by_email || '').toLowerCase().trim(),
        user_role: user.role || 'system',
        shared_with: historyAudience,
      });
    }
    if (service_type) {
      const SERVICE_TYPE_LABELS = { local: 'Atendimento Local', remoto: 'Atendimento Remoto' };
      historyEntries.push({
        ticket_id: ticketId,
        ticket_number: ticket.ticket_number || '',
        action: 'service_type_changed',
        field: 'service_type',
        old_value: ticket.service_type || '',
        new_value: service_type,
        description: `Tipo de atendimento alterado de "${SERVICE_TYPE_LABELS[ticket.service_type] || 'Não definido'}" para "${SERVICE_TYPE_LABELS[service_type] || service_type}"`,
        user_name: user.full_name || user.email || 'Sistema',
        user_email: user.email || '',
        requester_email: (ticket.opened_by_email || '').toLowerCase().trim(),
        user_role: user.role || 'system',
        shared_with: historyAudience,
      });
    }
    if (satisfaction_rating !== undefined && satisfaction_rating !== null) {
      historyEntries.push({
        ticket_id: ticketId,
        ticket_number: ticket.ticket_number || '',
        action: 'rating_submitted',
        field: 'satisfaction_rating',
        old_value: ticket.satisfaction_rating ? String(ticket.satisfaction_rating) : '',
        new_value: String(satisfaction_rating),
        description: `Avaliação de satisfação: ${satisfaction_rating} estrela(s)`,
        user_name: user.full_name || user.email || 'Sistema',
        user_email: user.email || '',
        requester_email: (ticket.opened_by_email || '').toLowerCase().trim(),
        user_role: user.role || 'system',
        shared_with: historyAudience,
      });
    }
    if (assigned_technician !== undefined) {
      historyEntries.push({
        ticket_id: ticketId,
        ticket_number: ticket.ticket_number || '',
        action: 'status_changed',
        field: 'assigned_technician',
        old_value: ticket.assigned_technician || '',
        new_value: assigned_technician || '',
        description: assigned_technician
          ? `Técnico atribuído: ${assigned_technician}`
          : 'Técnico removido do chamado',
        user_name: user.full_name || user.email || 'Sistema',
        user_email: user.email || '',
        requester_email: (ticket.opened_by_email || '').toLowerCase().trim(),
        user_role: user.role || 'system',
        shared_with: historyAudience,
      });
    }
    if (historyEntries.length > 0) {
      try {
        await base44.asServiceRole.entities.TicketHistory.bulkCreate(historyEntries);
      } catch (e) {
        // History logging failure should not block the main operation
      }

      // Send notification email to the client for any status or service_type change
      const clientEmail = (ticket.opened_by_email || '').toLowerCase().trim();
      const hasStatusOrServiceChange = historyEntries.some(e => e.field === 'status' || e.field === 'service_type');
      if (clientEmail && hasStatusOrServiceChange) {
        const ticketNumber = ticket.ticket_number || '';
        const changesSummary = historyEntries.map(e => e.description).join('\n');
        const clientBody = buildClientMessage(
          ticket,
          updated.status || status,
          service_type || ticket.service_type,
          changesSummary
        );

        const currentStatusLabel = STATUS_LABELS[updated.status] || updated.status || 'Atualizacao';

        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: 'TEC.IN MSP <noreply@tecinmsp.com.br>',
              to: clientEmail,
              subject: `[${ticketNumber}] ${currentStatusLabel}: ${ticket.subject}`,
              text: clientBody,
            }),
          });
        } catch (e) {
          // Email notification failure should not block the main operation
        }
      }
    }

    const isCustomer = user.role !== 'admin';
    const isCustomerClosureWithRating =
      isCustomer &&
      (status === 'resolved' || status === 'closed') &&
      satisfaction_rating !== undefined &&
      satisfaction_rating !== null;

    if (isCustomerClosureWithRating) {
      try {
        await sendRatingNotification(
          base44,
          ticket,
          clientRecord,
          user,
          status,
          satisfaction_rating,
          resolution_feedback
        );
      } catch (e) {
        console.error('Falha no envio do e-mail de avaliacao do chamado:', e.message);
      }
    }

    return Response.json({ success: true, ticket: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});