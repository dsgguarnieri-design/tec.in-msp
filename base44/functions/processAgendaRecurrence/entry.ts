import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const COPY_FIELDS = [
  'description', 'priority', 'location', 'assigned_to', 'labels', 'checklist', 'links',
  'client_id', 'asset_id', 'support_ticket_id', 'reminder_minutes', 'recurrence',
  'calendar_connection_id', 'calendar_provider', 'outlook_sync_enabled',
];

function shiftDate(value: unknown, recurrence: string) {
  if (!value) return '';
  const date = new Date(String(value));
  if (!Number.isFinite(date.getTime())) return '';
  if (recurrence === 'daily') date.setDate(date.getDate() + 1);
  if (recurrence === 'weekly') date.setDate(date.getDate() + 7);
  if (recurrence === 'monthly') date.setMonth(date.getMonth() + 1);
  if (recurrence === 'yearly') date.setFullYear(date.getFullYear() + 1);
  return date.toISOString();
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    const base44 = createClientFromRequest(req);
    const cards = await base44.asServiceRole.entities.AgendaCard.filter({ status: 'completed' }, '-updated_date', 1000);
    let created = 0;
    let skipped = 0;
    const errors: Array<{ card_id: string; error: string }> = [];

    for (const card of cards || []) {
      if (!['daily', 'weekly', 'monthly', 'yearly'].includes(card.recurrence) || card.recurrence_generated_at) {
        skipped += 1;
        continue;
      }

      try {
        const columns = await base44.asServiceRole.entities.AgendaColumn.filter({ board_id: card.board_id }, 'position', 100);
        const target = (columns || []).find((column: any) => !column.is_archived && !column.is_done);
        if (!target) throw new Error('Quadro sem coluna ativa para a próxima ocorrência.');

        const existing = await base44.asServiceRole.entities.AgendaCard.filter({ column_id: target.id, status: 'active' }, 'position', 500);
        const payload: Record<string, unknown> = {
          board_id: card.board_id,
          column_id: target.id,
          title: card.title,
          position: existing.length,
          status: 'active',
          start_at: shiftDate(card.start_at, card.recurrence),
          end_at: shiftDate(card.end_at, card.recurrence),
          due_at: shiftDate(card.due_at, card.recurrence),
          created_by_email: card.created_by_email || 'automacao@sentix.local',
          recurrence_source_card_id: card.id,
          external_event_id: '',
          external_web_link: '',
          external_sync_status: card.calendar_connection_id ? 'pending' : 'not_synced',
          outlook_event_id: '',
          outlook_web_link: '',
          outlook_sync_status: card.outlook_sync_enabled ? 'pending' : 'not_synced',
        };
        for (const field of COPY_FIELDS) {
          if (card[field] !== undefined) payload[field] = card[field];
        }

        const nextCard = await base44.asServiceRole.entities.AgendaCard.create(payload);
        await base44.asServiceRole.entities.AgendaCard.update(card.id, { recurrence_generated_at: new Date().toISOString() });
        await base44.asServiceRole.entities.AgendaActivity.create({
          board_id: card.board_id,
          card_id: nextCard.id,
          action: 'created',
          description: `Próxima ocorrência de “${card.title}” criada automaticamente.`,
          user_email: 'automacao@sentix.local',
          metadata: { recurrence_source_card_id: card.id, recurrence: card.recurrence },
        });
        created += 1;
      } catch (error) {
        errors.push({ card_id: card.id, error: error instanceof Error ? error.message : String(error) });
      }
    }

    return Response.json({ success: errors.length === 0, created, skipped, errors }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error instanceof Error ? error.message : String(error) }, { status: 200 });
  }
});
