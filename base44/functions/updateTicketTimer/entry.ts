import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const STATUS_LABELS = {
  open: 'Aberto',
  in_progress: 'Em Andamento',
  service_completed: 'Serviço Concluído',
  reopened: 'Reaberto',
  resolved: 'Resolvido',
  closed: 'Fechado',
};

const statusMessages = {
  in_progress: 'Nosso tecnico iniciou o atendimento do seu chamado. Em breve voce recebera mais informacoes sobre o andamento do servico. Caso precise interagir, utilize o painel do cliente ou o aplicativo mobile.',
  service_completed: 'O servico solicitado foi concluido pelo nosso tecnico. Por favor, acesse o painel do cliente ou o aplicativo mobile para revisar e confirmar se a solucao atendeu as suas necessidades. Se tudo estiver correto, finalize o atendimento; caso contrario, voce pode reabrir o chamado.',
};

// Regra de faturação: ≤60min = 1h; >60min arredonda para cima em blocos de 30min
function billableMsFromTotal(totalMs) {
  const totalMinutes = (totalMs || 0) / 60000;
  if (totalMinutes <= 0) return 0;
  const billableMinutes = totalMinutes <= 60 ? 60 : Math.ceil(totalMinutes / 30) * 30;
  return billableMinutes * 60000;
}

function formatHoursLabel(ms) {
  const totalMinutes = Math.round((ms || 0) / 60000);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

async function sendClientEmail(ticket, newStatus) {
  const clientEmail = (ticket.opened_by_email || '').toLowerCase().trim();
  if (!clientEmail) return;

  const ticketNumber = ticket.ticket_number || '';
  const subject = ticket.subject || '';
  const currentStatusLabel = STATUS_LABELS[newStatus] || newStatus || '—';
  const guidance = statusMessages[newStatus] || 'Ha uma atualizacao no seu chamado. Acompanhe pelo painel do cliente ou pelo aplicativo mobile da TEC.IN MSP.';

  const body = `Ola,

Ha uma atualizacao no seu chamado na TEC.IN MSP.

TICKET: ${ticketNumber}
ASSUNTO: ${subject}
STATUS ATUAL: ${currentStatusLabel}

${guidance}

---
Acompanhe pelo painel do cliente (intranet) ou pelo aplicativo mobile da TEC.IN MSP.
Em caso de duvidas, responda a este e-mail ou abra um novo chamado.
`;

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
        subject: `[${ticketNumber}] ${currentStatusLabel}: ${subject}`,
        text: body,
      }),
    });
  } catch (e) {
    // Email notification failure should not block the main operation
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    if (user.role !== 'admin') {
      return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });
    }

    const body = await req.json();
    const { ticketId, action, total_minutes } = body;

    if (!ticketId) {
      return Response.json({ error: 'ticketId é obrigatório' }, { status: 400 });
    }
    const validActions = ['start', 'pause', 'resume', 'finish', 'set_time'];
    if (!validActions.includes(action)) {
      return Response.json({ error: 'Ação inválida. Use: start, pause, resume, finish ou set_time' }, { status: 400 });
    }

    const ticket = await base44.asServiceRole.entities.SupportTicket.get(ticketId);
    if (!ticket) {
      return Response.json({ error: 'Chamado não encontrado' }, { status: 404 });
    }

    const now = Date.now();
    const accumulated = ticket.timer_accumulated_ms || 0;
    const startedAt = ticket.timer_started_at ? new Date(ticket.timer_started_at).getTime() : null;
    const currentStatus = ticket.timer_status || 'idle';

    const updateData = {};

    if (action === 'start') {
      // Se já está rodando, apenas retorna sucesso sem erro
      if (currentStatus === 'running') {
        return Response.json({ success: true, ticket });
      }
      // Permite iniciar de qualquer estado (idle, paused, completed)
      // Preserva timer_accumulated_ms para continuidade em reaberturas
      updateData.timer_status = 'running';
      updateData.timer_started_at = new Date(now).toISOString();
      if (ticket.status === 'open') {
        updateData.status = 'in_progress';
      }
    } else if (action === 'pause') {
      if (currentStatus !== 'running') {
        return Response.json({ error: 'O cronômetro não está em execução' }, { status: 400 });
      }
      const elapsed = startedAt ? now - startedAt : 0;
      updateData.timer_status = 'paused';
      updateData.timer_accumulated_ms = accumulated + elapsed;
      updateData.timer_started_at = null;
    } else if (action === 'resume') {
      if (currentStatus !== 'paused') {
        return Response.json({ error: 'O cronômetro não está pausado' }, { status: 400 });
      }
      updateData.timer_status = 'running';
      updateData.timer_started_at = new Date(now).toISOString();
    } else if (action === 'finish') {
      if (currentStatus === 'completed') {
        return Response.json({ error: 'O cronômetro já foi concluído' }, { status: 400 });
      }
      let total = accumulated;
      if (currentStatus === 'running' && startedAt) {
        total += now - startedAt;
      }
      updateData.timer_status = 'completed';
      updateData.timer_started_at = null;
      updateData.timer_accumulated_ms = total;
      updateData.service_total_time_ms = total;
      updateData.status = 'service_completed';
      updateData.service_completed_at = new Date(now).toISOString();
      updateData.closure_reminder_last_sent_at = null;
      updateData.closure_reminder_count = 0;

      updateData.billable_time_ms = billableMsFromTotal(total);
    } else if (action === 'set_time') {
      // Ajuste manual das horas usadas no atendimento (admin).
      const requestedMinutes = Number(total_minutes);
      if (!Number.isFinite(requestedMinutes) || requestedMinutes < 0) {
        return Response.json({ error: 'Informe um tempo válido em horas e minutos' }, { status: 400 });
      }
      const newTotal = Math.round(requestedMinutes * 60000);
      updateData.timer_accumulated_ms = newTotal;
      // Cronômetro em execução continua a contar a partir do valor ajustado
      updateData.timer_started_at = currentStatus === 'running' ? new Date(now).toISOString() : null;
      if (currentStatus === 'completed') {
        updateData.service_total_time_ms = newTotal;
        updateData.billable_time_ms = billableMsFromTotal(newTotal);
      }
    }

    const updated = await base44.asServiceRole.entities.SupportTicket.update(ticketId, updateData);

    // Registro no histórico do chamado quando o tempo é ajustado manualmente
    if (action === 'set_time') {
      const previousTotal = currentStatus === 'completed'
        ? (ticket.service_total_time_ms || 0)
        : (currentStatus === 'running' && startedAt ? accumulated + (now - startedAt) : accumulated);
      try {
        await base44.asServiceRole.entities.TicketHistory.create({
          ticket_id: ticketId,
          ticket_number: ticket.ticket_number || '',
          action: 'time_adjusted',
          field: 'timer_accumulated_ms',
          old_value: formatHoursLabel(previousTotal),
          new_value: formatHoursLabel(updateData.timer_accumulated_ms),
          description: `Tempo do atendimento ajustado de ${formatHoursLabel(previousTotal)} para ${formatHoursLabel(updateData.timer_accumulated_ms)}`,
          user_name: user.full_name || user.email || 'Sistema',
          user_email: user.email || '',
          requester_email: (ticket.opened_by_email || '').toLowerCase().trim(),
          user_role: user.role || 'admin',
          shared_with: ticket.shared_with || [],
        });
      } catch (e) {
        // Histórico não deve bloquear o ajuste do tempo
      }
    }

    // Send notification email to the client if the status changed
    const oldStatus = ticket.status;
    const newStatus = updateData.status;
    if (newStatus && newStatus !== oldStatus) {
      await sendClientEmail(ticket, newStatus);

      // Log history entry for status change
      try {
        await base44.asServiceRole.entities.TicketHistory.create({
          ticket_id: ticketId,
          ticket_number: ticket.ticket_number || '',
          action: 'status_changed',
          field: 'status',
          old_value: oldStatus || '',
          new_value: newStatus,
          description: `Status alterado de "${STATUS_LABELS[oldStatus] || oldStatus || '—'}" para "${STATUS_LABELS[newStatus] || newStatus}"`,
          user_name: user.full_name || user.email || 'Sistema',
          user_email: user.email || '',
          requester_email: (ticket.opened_by_email || '').toLowerCase().trim(),
          user_role: user.role || 'system',
          shared_with: ticket.shared_with || [],
        });
      } catch (e) {
        // History logging failure should not block the main operation
      }
    }

    return Response.json({ success: true, ticket: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});