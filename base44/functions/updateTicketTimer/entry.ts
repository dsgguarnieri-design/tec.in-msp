import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    if (user.role !== 'admin') {
      return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });
    }

    const body = await req.json();
    const { ticketId, action } = body;

    if (!ticketId) {
      return Response.json({ error: 'ticketId é obrigatório' }, { status: 400 });
    }
    const validActions = ['start', 'pause', 'resume', 'finish'];
    if (!validActions.includes(action)) {
      return Response.json({ error: 'Ação inválida. Use: start, pause, resume ou finish' }, { status: 400 });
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

      // Regra de faturação: ≤60min = 1h; >60min arredonda para cima em blocos de 30min
      const totalMinutes = total / 60000;
      let billableMinutes;
      if (totalMinutes <= 0) {
        billableMinutes = 0;
      } else if (totalMinutes <= 60) {
        billableMinutes = 60;
      } else {
        billableMinutes = Math.ceil(totalMinutes / 30) * 30;
      }
      updateData.billable_time_ms = billableMinutes * 60000;
    }

    const updated = await base44.asServiceRole.entities.SupportTicket.update(ticketId, updateData);

    return Response.json({ success: true, ticket: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});