import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

import { cachedAgendaRead, invalidateAgendaReads, isAgendaRateLimit } from '../../shared/agendaReads.ts';

const DEFAULT_COLUMNS = [
  { name: 'Caixa de entrada', color: '#64748b', position: 0, is_done: false },
  { name: 'Planejado', color: '#2563eb', position: 1, is_done: false },
  { name: 'Em andamento', color: '#f59e0b', position: 2, is_done: false },
  { name: 'Aguardando', color: '#8b5cf6', position: 3, is_done: false },
  { name: 'Concluído', color: '#16a34a', position: 4, is_done: true },
];

const CARD_FIELDS = [
  'board_id', 'column_id', 'title', 'description', 'priority', 'position', 'status', 'start_at', 'end_at',
  'due_at', 'completed_at', 'location', 'assigned_to', 'labels', 'checklist', 'links', 'client_id',
  'attachments',
  'asset_id', 'support_ticket_id', 'reminder_minutes', 'last_reminder_at', 'recurrence',
  'recurrence_generated_at', 'recurrence_source_card_id',
  'calendar_connection_id', 'calendar_provider', 'external_event_id', 'external_web_link',
  'external_sync_status', 'external_last_sync_at', 'external_sync_error',
  'outlook_sync_enabled', 'outlook_event_id', 'outlook_web_link', 'outlook_sync_status',
  'outlook_last_sync_at', 'outlook_sync_error', 'is_demo',
];

function error(message: string, status = 400) {
  return Response.json({ success: false, error: message }, { status });
}

function pick(source: Record<string, unknown>, fields: string[]) {
  const result: Record<string, unknown> = {};
  for (const field of fields) {
    if (source[field] !== undefined) result[field] = source[field];
  }
  return result;
}

function cleanText(value: unknown, limit = 5000) {
  return String(value || '').trim().slice(0, limit);
}

function cleanAttachments(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 20).map((item: any) => ({
    id: cleanText(item?.id, 100) || crypto.randomUUID(),
    file_url: cleanText(item?.file_url, 2000),
    file_name: cleanText(item?.file_name, 260),
    file_type: cleanText(item?.file_type, 160),
    file_size: Math.max(0, Number(item?.file_size) || 0),
    uploaded_at: cleanText(item?.uploaded_at, 80) || new Date().toISOString(),
    uploaded_by: cleanText(item?.uploaded_by, 320),
  })).filter((item: any) => /^https?:\/\//i.test(item.file_url) && item.file_name);
}

function createTicketNumber() {
  const year = new Date().toLocaleDateString('en-US', { timeZone: 'America/Sao_Paulo', year: 'numeric' });
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(-6).toUpperCase();
  return `#${year}-${suffix}`;
}

async function activity(base44: any, user: any, data: Record<string, unknown>) {
  return base44.asServiceRole.entities.AgendaActivity.create({
    board_id: data.board_id,
    card_id: data.card_id || '',
    action: data.action,
    description: cleanText(data.description, 4000),
    user_email: user.email,
    metadata: data.metadata || {},
  });
}

async function createDefaultBoard(base44: any, user: any, name = 'Agenda Administrativa', isDemo = false) {
  const existing = await base44.asServiceRole.entities.AgendaBoard.list('position', 200);
  const board = await base44.asServiceRole.entities.AgendaBoard.create({
    name: cleanText(name, 120) || 'Agenda Administrativa',
    description: 'Planejamento e acompanhamento interno dos administradores.',
    color: '#2563eb',
    position: existing.length,
    visibility: 'admin_shared',
    owner_email: user.email,
    is_archived: false,
    is_demo: Boolean(isDemo),
  });
  const columns = [];
  for (const column of DEFAULT_COLUMNS) {
    columns.push(await base44.asServiceRole.entities.AgendaColumn.create({ board_id: board.id, ...column, is_archived: false }));
  }
  await activity(base44, user, {
    board_id: board.id,
    action: 'created',
    description: `Quadro “${board.name}” criado.`,
  });
  return { board, columns };
}

Deno.serve(async (req) => {
  let writing = false;
  try {
    if (req.method !== 'POST') return error('Método não permitido.', 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return error('Não autorizado.', 401);
    const perms: any = (user as any).permissions || {};
    const canRead = user.role === 'admin' || perms['agenda.read'] === true;
    const canWrite = user.role === 'admin' || perms['agenda.write'] === true;
    if (!canRead) return error('Agenda restrita. Sem permissão de visualização.', 403);

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // Leitura (service role) — disponível para quem tem agenda.read
    if (action === 'list') {
      const boardFilter = body.demo_filter && typeof body.demo_filter === 'object' ? body.demo_filter : {};
      const scope = JSON.stringify(boardFilter);
      // Coalesce repeated page/realtime loads and avoid a simultaneous burst of entity queries.
      const boards = await cachedAgendaRead('boards:' + scope, () => base44.asServiceRole.entities.AgendaBoard.filter(boardFilter, 'position', 200));
      const columns = await cachedAgendaRead('columns', () => base44.asServiceRole.entities.AgendaColumn.list('position', 500));
      const cards = await cachedAgendaRead('cards:' + scope, () => base44.asServiceRole.entities.AgendaCard.filter(boardFilter, 'position', 1000));
      let visibleBoards = boards.filter((b: any) => !b.is_archived);
      let visibleColumns = columns.filter((c: any) => !c.is_archived);
      let visibleCards = cards;
      // Não-admins enxergam apenas a própria agenda: cartões atribuídos a eles ou criados por eles,
      // e somente quadros que contenham esses cartões (ou que sejam de sua autoria).
      if (user.role !== 'admin') {
        const email = String(user.email || '').toLowerCase();
        visibleCards = cards.filter((c: any) => {
          const assigned = Array.isArray(c.assigned_to) ? c.assigned_to.map((a: any) => String(a).toLowerCase()) : [];
          return assigned.includes(email) || String(c.created_by_email || '').toLowerCase() === email;
        });
        const cardBoardIds = new Set(visibleCards.map((c: any) => c.board_id));
        visibleBoards = visibleBoards.filter((b: any) => String(b.owner_email || '').toLowerCase() === email || cardBoardIds.has(b.id));
        const boardIds = new Set(visibleBoards.map((b: any) => b.id));
        visibleColumns = visibleColumns.filter((c: any) => boardIds.has(c.board_id));
      }
      return Response.json({ success: true, boards: visibleBoards, columns: visibleColumns, cards: visibleCards });
    }

    if (action === 'listHolidays') {
      const holidays = await cachedAgendaRead('holidays', () => base44.asServiceRole.entities.AgendaHoliday.list('date', 500));
      return Response.json({ success: true, holidays });
    }

    // Tudo o que vem a seguir modifica a agenda — exige agenda.write
    if (!canWrite) return error('Sem permissão para editar a agenda.', 403);

    writing = true;
    invalidateAgendaReads();

    if (action === 'bootstrap') {
      const isDemo = Boolean(body.is_demo);
      const boards = await base44.asServiceRole.entities.AgendaBoard.list('position', 200);
      const activeBoards = boards.filter((board: any) => !board.is_archived && Boolean(board.is_demo) === isDemo);
      if (activeBoards.length > 0) return Response.json({ success: true, created: false });
      const created = await createDefaultBoard(base44, user, body.name, isDemo);
      return Response.json({ success: true, created: true, ...created });
    }

    if (action === 'createBoard') {
      const created = await createDefaultBoard(base44, user, body.name, Boolean(body.is_demo));
      return Response.json({ success: true, ...created });
    }

    if (action === 'updateBoard') {
      if (!body.board_id) return error('board_id é obrigatório.');
      const board = await base44.asServiceRole.entities.AgendaBoard.get(body.board_id).catch(() => null);
      if (!board) return error('Quadro não encontrado.', 404);
      const updates = pick(body.board || {}, ['name', 'description', 'color', 'position', 'is_archived']);
      if (updates.name !== undefined) updates.name = cleanText(updates.name, 120);
      const updated = await base44.asServiceRole.entities.AgendaBoard.update(board.id, updates);
      return Response.json({ success: true, board: updated });
    }

    if (action === 'deleteBoard') {
      if (!body.board_id) return error('board_id é obrigatório.');
      const board = await base44.asServiceRole.entities.AgendaBoard.get(body.board_id).catch(() => null);
      if (!board) return error('Quadro não encontrado.', 404);
      const activeBoards = (await base44.asServiceRole.entities.AgendaBoard.list('position', 200)).filter((item: any) => !item.is_archived);
      if (activeBoards.length <= 1) return error('Mantenha pelo menos um quadro ativo na agenda.');

      const [columns, cards, activities] = await Promise.all([
        base44.asServiceRole.entities.AgendaColumn.filter({ board_id: board.id }, 'position', 500),
        base44.asServiceRole.entities.AgendaCard.filter({ board_id: board.id }, 'position', 2000),
        base44.asServiceRole.entities.AgendaActivity.filter({ board_id: board.id }, '-created_date', 2000),
      ]);
      for (const item of activities || []) await base44.asServiceRole.entities.AgendaActivity.delete(item.id);
      for (const item of cards || []) {
        if (item.support_ticket_id) await base44.asServiceRole.entities.SupportTicket.update(item.support_ticket_id, { agenda_card_id: '' }).catch(() => null);
        await base44.asServiceRole.entities.AgendaCard.delete(item.id);
      }
      for (const item of columns || []) await base44.asServiceRole.entities.AgendaColumn.delete(item.id);
      await base44.asServiceRole.entities.AgendaBoard.delete(board.id);
      return Response.json({ success: true, deleted: { board: 1, columns: columns.length, cards: cards.length } });
    }

    if (action === 'createColumn') {
      if (!body.board_id) return error('board_id é obrigatório.');
      const columns = await base44.asServiceRole.entities.AgendaColumn.filter({ board_id: body.board_id }, 'position', 100);
      const column = await base44.asServiceRole.entities.AgendaColumn.create({
        board_id: body.board_id,
        name: cleanText(body.name, 80) || 'Nova coluna',
        color: body.color || '#64748b',
        position: columns.length,
        is_done: Boolean(body.is_done),
        is_archived: false,
      });
      return Response.json({ success: true, column });
    }

    if (action === 'updateColumn') {
      if (!body.column_id) return error('column_id é obrigatório.');
      const column = await base44.asServiceRole.entities.AgendaColumn.get(body.column_id).catch(() => null);
      if (!column) return error('Coluna não encontrada.', 404);
      const updates = pick(body.column || {}, ['name', 'color', 'position', 'is_done', 'is_archived', 'wip_limit']);
      if (updates.name !== undefined) updates.name = cleanText(updates.name, 80);
      const updated = await base44.asServiceRole.entities.AgendaColumn.update(column.id, updates);
      return Response.json({ success: true, column: updated });
    }

    if (action === 'deleteColumn') {
      if (!body.column_id) return error('column_id é obrigatório.');
      const column = await base44.asServiceRole.entities.AgendaColumn.get(body.column_id).catch(() => null);
      if (!column) return error('Coluna não encontrada.', 404);
      const activeColumns = (await base44.asServiceRole.entities.AgendaColumn.filter({ board_id: column.board_id }, 'position', 500)).filter((item: any) => !item.is_archived);
      if (activeColumns.length <= 1) return error('Mantenha pelo menos uma coluna ativa no quadro.');
      const cards = await base44.asServiceRole.entities.AgendaCard.filter({ column_id: column.id }, 'position', 2000);
      let destination = null;
      if (cards.length) {
        if (!body.destination_column_id) return error('Escolha outra coluna para receber os cartões existentes.');
        destination = await base44.asServiceRole.entities.AgendaColumn.get(body.destination_column_id).catch(() => null);
        if (!destination || destination.board_id !== column.board_id || destination.id === column.id || destination.is_archived) {
          return error('A coluna de destino é inválida.');
        }
        const destinationCards = await base44.asServiceRole.entities.AgendaCard.filter({ column_id: destination.id }, 'position', 2000);
        for (let index = 0; index < cards.length; index += 1) {
          const card = cards[index];
          const nextStatus = card.status === 'archived' ? 'archived' : destination.is_done ? 'completed' : card.status === 'completed' ? 'active' : card.status;
          await base44.asServiceRole.entities.AgendaCard.update(card.id, {
            column_id: destination.id,
            position: destinationCards.length + index,
            status: nextStatus,
            ...(nextStatus === 'completed' ? { completed_at: card.completed_at || new Date().toISOString() } : nextStatus === 'active' ? { completed_at: '' } : {}),
          });
        }
      }
      await base44.asServiceRole.entities.AgendaColumn.delete(column.id);
      await activity(base44, user, {
        board_id: column.board_id,
        action: 'updated',
        description: cards.length ? `Coluna “${column.name}” excluída; ${cards.length} cartão(ões) movido(s) para “${destination.name}”.` : `Coluna “${column.name}” excluída.`,
      });
      return Response.json({ success: true, moved_cards: cards.length });
    }

    if (action === 'createCard') {
      const source = body.card || {};
      if (!source.board_id || !source.column_id) return error('Quadro e coluna são obrigatórios.');
      const title = cleanText(source.title, 220);
      if (!title) return error('O título do cartão é obrigatório.');
      const existing = await base44.asServiceRole.entities.AgendaCard.filter({ column_id: source.column_id, status: 'active' }, 'position', 500);
      const payload = pick(source, CARD_FIELDS);
      payload.board_id = source.board_id;
      payload.column_id = source.column_id;
      payload.title = title;
      payload.description = cleanText(source.description, 12000);
      if (source.attachments !== undefined) payload.attachments = cleanAttachments(source.attachments);
      payload.position = Number.isFinite(Number(source.position)) ? Number(source.position) : existing.length;
      payload.status = source.status || 'active';
      payload.created_by_email = user.email;
      const card = await base44.asServiceRole.entities.AgendaCard.create(payload);
      if (card.support_ticket_id) {
        await base44.asServiceRole.entities.SupportTicket.update(card.support_ticket_id, { agenda_card_id: card.id }).catch(() => null);
      }
      await activity(base44, user, {
        board_id: card.board_id,
        card_id: card.id,
        action: 'created',
        description: `Cartão “${card.title}” criado.`,
      });
      return Response.json({ success: true, card });
    }

    if (action === 'createCardFromTicket') {
      if (!body.ticket_id) return error('ticket_id é obrigatório.');
      const ticket = await base44.asServiceRole.entities.SupportTicket.get(body.ticket_id).catch(() => null);
      if (!ticket) return error('Chamado não encontrado.', 404);
      if (ticket.agenda_card_id) {
        const linked = await base44.asServiceRole.entities.AgendaCard.get(ticket.agenda_card_id).catch(() => null);
        if (linked) return Response.json({ success: true, created: false, card: linked });
      }
      const duplicates = await base44.asServiceRole.entities.AgendaCard.filter({ support_ticket_id: ticket.id }, '-created_date', 10);
      if (duplicates?.[0]) {
        await base44.asServiceRole.entities.SupportTicket.update(ticket.id, { agenda_card_id: duplicates[0].id });
        return Response.json({ success: true, created: false, card: duplicates[0] });
      }

      let boards = (await base44.asServiceRole.entities.AgendaBoard.list('position', 200)).filter((item: any) => !item.is_archived);
      if (!boards.length) {
        const created = await createDefaultBoard(base44, user);
        boards = [created.board];
      }
      const board = body.board_id ? boards.find((item: any) => item.id === body.board_id) || boards[0] : boards[0];
      const columns = (await base44.asServiceRole.entities.AgendaColumn.filter({ board_id: board.id }, 'position', 200)).filter((item: any) => !item.is_archived);
      const column = columns.find((item: any) => !item.is_done) || columns[0];
      if (!column) return error('O quadro não possui coluna disponível.');
      const existing = await base44.asServiceRole.entities.AgendaCard.filter({ column_id: column.id, status: 'active' }, 'position', 500);
      const isClosed = ['resolved', 'closed'].includes(ticket.status);
      const card = await base44.asServiceRole.entities.AgendaCard.create({
        board_id: board.id,
        column_id: column.id,
        title: `${ticket.ticket_number || 'Chamado'} — ${ticket.subject || 'Sem assunto'}`,
        description: ticket.description || '',
        priority: ticket.priority || 'Média',
        position: existing.length,
        status: isClosed ? 'completed' : 'active',
        completed_at: isClosed ? new Date().toISOString() : '',
        client_id: ticket.client_id,
        asset_id: ticket.asset_id || '',
        support_ticket_id: ticket.id,
        assigned_to: ticket.assigned_technician ? [ticket.assigned_technician] : [],
        labels: [{ id: crypto.randomUUID(), name: 'Chamado', color: '#ef4444' }],
        checklist: [],
        links: [],
        attachments: cleanAttachments(ticket.attachments),
        recurrence: 'none',
        outlook_sync_enabled: false,
        created_by_email: user.email,
      });
      await base44.asServiceRole.entities.SupportTicket.update(ticket.id, { agenda_card_id: card.id });
      await activity(base44, user, { board_id: board.id, card_id: card.id, action: 'created', description: `Cartão criado a partir do chamado ${ticket.ticket_number || ticket.id}.` });
      return Response.json({ success: true, created: true, card });
    }

    if (action === 'updateCard') {
      if (!body.card_id) return error('card_id é obrigatório.');
      const current = await base44.asServiceRole.entities.AgendaCard.get(body.card_id).catch(() => null);
      if (!current) return error('Cartão não encontrado.', 404);
      const updates = pick(body.card || {}, CARD_FIELDS);
      if (updates.title !== undefined) {
        updates.title = cleanText(updates.title, 220);
        if (!updates.title) return error('O título do cartão é obrigatório.');
      }
      if (updates.description !== undefined) updates.description = cleanText(updates.description, 12000);
      if (updates.attachments !== undefined) updates.attachments = cleanAttachments(updates.attachments);
      const destinationBoardId = cleanText(updates.board_id || current.board_id, 200);
      const destinationColumnId = cleanText(updates.column_id || current.column_id, 200);
      if (destinationBoardId !== current.board_id || destinationColumnId !== current.column_id) {
        const [destinationBoard, destinationColumn] = await Promise.all([
          base44.asServiceRole.entities.AgendaBoard.get(destinationBoardId).catch(() => null),
          base44.asServiceRole.entities.AgendaColumn.get(destinationColumnId).catch(() => null),
        ]);
        if (!destinationBoard || destinationBoard.is_archived) return error('O quadro de destino não está disponível.');
        if (!destinationColumn || destinationColumn.is_archived || destinationColumn.board_id !== destinationBoard.id) return error('A coluna de destino não pertence ao quadro selecionado.');
        const destinationCards = await base44.asServiceRole.entities.AgendaCard.filter({ column_id: destinationColumn.id }, 'position', 2000);
        updates.board_id = destinationBoard.id;
        updates.column_id = destinationColumn.id;
        updates.position = destinationCards.filter((item: any) => item.id !== current.id).length;
        if (current.status !== 'archived') {
          updates.status = destinationColumn.is_done ? 'completed' : current.status === 'completed' ? 'active' : current.status;
          updates.completed_at = destinationColumn.is_done ? current.completed_at || new Date().toISOString() : '';
        }
      }
      if (updates.status === 'completed' && !current.completed_at) updates.completed_at = new Date().toISOString();
      if (updates.status === 'active') updates.completed_at = '';
      const card = await base44.asServiceRole.entities.AgendaCard.update(current.id, updates);
      if (updates.support_ticket_id !== undefined && updates.support_ticket_id !== current.support_ticket_id) {
        if (current.support_ticket_id) {
          const oldTicket = await base44.asServiceRole.entities.SupportTicket.get(current.support_ticket_id).catch(() => null);
          if (oldTicket?.agenda_card_id === current.id) await base44.asServiceRole.entities.SupportTicket.update(oldTicket.id, { agenda_card_id: '' });
        }
        if (updates.support_ticket_id) await base44.asServiceRole.entities.SupportTicket.update(updates.support_ticket_id, { agenda_card_id: current.id }).catch(() => null);
      }
      const movedToAnotherBoard = card.board_id !== current.board_id;
      const actionName = movedToAnotherBoard ? 'moved' : updates.status === 'completed' ? 'completed' : updates.status === 'archived' ? 'archived' : 'updated';
      await activity(base44, user, {
        board_id: card.board_id,
        card_id: card.id,
        action: actionName,
        description: movedToAnotherBoard ? `Cartão “${card.title}” movido para outro quadro.` : actionName === 'completed' ? `Cartão “${card.title}” concluído.` : actionName === 'archived' ? `Cartão “${card.title}” arquivado.` : `Cartão “${card.title}” atualizado.`,
      });
      return Response.json({ success: true, card });
    }

    if (action === 'createTicketFromCard') {
      if (!body.card_id) return error('card_id é obrigatório.');
      const card = await base44.asServiceRole.entities.AgendaCard.get(body.card_id).catch(() => null);
      if (!card) return error('Cartão não encontrado.', 404);
      if (card.support_ticket_id) {
        const linked = await base44.asServiceRole.entities.SupportTicket.get(card.support_ticket_id).catch(() => null);
        if (linked) return Response.json({ success: true, created: false, ticket: linked });
      }
      if (!card.client_id) return error('Selecione uma empresa no cartão antes de transformá-lo em chamado.');
      const client = await base44.asServiceRole.entities.Client.get(card.client_id).catch(() => null);
      if (!client) return error('Empresa do cartão não encontrada.', 404);
      const requesterEmail = cleanText(body.requester_email || client.email || client.shared_with?.[0] || user.email, 320).toLowerCase();
      const sharedWith = Array.from(new Set([...(client.shared_with || []), client.email, requesterEmail].filter(Boolean)));
      const queue = await base44.asServiceRole.entities.SupportTicket.filter({ status: 'open' }, 'queue_order', 1000);
      const ticket = await base44.asServiceRole.entities.SupportTicket.create({
        client_id: card.client_id,
        asset_id: card.asset_id || '',
        agenda_card_id: card.id,
        ticket_number: createTicketNumber(),
        category: cleanText(body.category, 120) || 'Suporte em Geral',
        priority: card.priority || 'Média',
        subject: card.title,
        description: card.description || `Chamado criado a partir do cartão “${card.title}”.`,
        attachments: (card.attachments || []).map((item: any) => ({ file_url: item.file_url, file_name: item.file_name, file_type: item.file_type })),
        status: 'open',
        source: 'admin',
        opened_by_name: requesterEmail.split('@')[0] || user.full_name || 'Administrador',
        opened_by_email: requesterEmail,
        shared_with: sharedWith,
        queue_order: queue.length,
        timer_status: 'idle',
        unread_count_admin: 0,
        unread_count_gestor: 0,
        unread_count_client: 0,
      });
      await base44.asServiceRole.entities.AgendaCard.update(card.id, { support_ticket_id: ticket.id });
      await base44.asServiceRole.entities.TicketHistory.create({
        ticket_id: ticket.id,
        ticket_number: ticket.ticket_number,
        action: 'created',
        description: `Chamado criado a partir do cartão “${card.title}”.`,
        user_name: user.full_name || user.email,
        user_email: user.email,
        requester_email: requesterEmail,
        user_role: 'admin',
        shared_with: sharedWith,
      });
      await activity(base44, user, { board_id: card.board_id, card_id: card.id, action: 'updated', description: `Cartão convertido no chamado ${ticket.ticket_number}.` });
      return Response.json({ success: true, created: true, ticket });
    }

    if (action === 'deleteCard') {
      if (!body.card_id) return error('card_id é obrigatório.');
      const card = await base44.asServiceRole.entities.AgendaCard.get(body.card_id).catch(() => null);
      if (!card) return error('Cartão não encontrado.', 404);
      const activities = await base44.asServiceRole.entities.AgendaActivity.filter({ card_id: card.id }, '-created_date', 1000);
      for (const item of activities || []) await base44.asServiceRole.entities.AgendaActivity.delete(item.id);
      if (card.support_ticket_id) await base44.asServiceRole.entities.SupportTicket.update(card.support_ticket_id, { agenda_card_id: '' }).catch(() => null);
      await base44.asServiceRole.entities.AgendaCard.delete(card.id);
      return Response.json({ success: true });
    }

    if (action === 'reorder') {
      const updates = Array.isArray(body.updates) ? body.updates.slice(0, 250) : [];
      if (!updates.length) return error('Nenhuma movimentação informada.');
      for (const item of updates) {
        if (!item?.id) continue;
        await base44.asServiceRole.entities.AgendaCard.update(item.id, {
          column_id: item.column_id,
          position: Number(item.position) || 0,
          ...(item.status ? { status: item.status, completed_at: item.status === 'completed' ? new Date().toISOString() : '' } : {}),
        });
      }
      if (body.moved_card_id && body.board_id) {
        await activity(base44, user, {
          board_id: body.board_id,
          card_id: body.moved_card_id,
          action: 'moved',
          description: cleanText(body.description, 500) || 'Cartão movimentado no quadro.',
        });
      }
      return Response.json({ success: true, updated: updates.length });
    }

    if (action === 'reorderColumns') {
      const updates = Array.isArray(body.updates) ? body.updates.slice(0, 50) : [];
      for (const item of updates) {
        if (item?.id) await base44.asServiceRole.entities.AgendaColumn.update(item.id, { position: Number(item.position) || 0 });
      }
      return Response.json({ success: true, updated: updates.length });
    }

    if (action === 'comment') {
      const card = await base44.asServiceRole.entities.AgendaCard.get(body.card_id).catch(() => null);
      if (!card) return error('Cartão não encontrado.', 404);
      const content = cleanText(body.content, 4000);
      if (!content) return error('Digite um comentário.');
      const item = await activity(base44, user, {
        board_id: card.board_id,
        card_id: card.id,
        action: 'comment',
        description: content,
      });
      return Response.json({ success: true, activity: item });
    }

    if (action === 'logOutlookSync') {
      const card = await base44.asServiceRole.entities.AgendaCard.get(body.card_id).catch(() => null);
      if (!card) return error('Cartão não encontrado.', 404);
      await activity(base44, user, {
        board_id: card.board_id,
        card_id: card.id,
        action: 'outlook_sync',
        description: cleanText(body.description, 500) || 'Cartão sincronizado com o Outlook.',
      });
      return Response.json({ success: true });
    }

    return error('Ação inválida.');
  } catch (cause) {
    const limited = isAgendaRateLimit(cause);
    return Response.json({ success: false, error: cause?.message || 'Falha ao processar a agenda.' }, { status: limited ? 429 : 500, headers: limited ? { 'Retry-After': '30', 'Cache-Control': 'no-store' } : { 'Cache-Control': 'no-store' } });
  } finally {
    if (writing) invalidateAgendaReads();
  }
});