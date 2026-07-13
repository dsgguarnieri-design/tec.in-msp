import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ messages: [] }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { hostname, client_id } = await req.json();

    if (!hostname || !client_id) {
      return Response.json({ messages: [] }, { status: 200 });
    }

    // Encontrar o ativo pelo hostname + client_id
    const existing = await base44.asServiceRole.entities.Asset.filter({ client_id, hostname });
    if (!existing || existing.length === 0) {
      return Response.json({ messages: [] }, { status: 200 });
    }

    const asset = existing[0];

    // Buscar mensagens nao entregues (enviadas pelo admin, ainda nao exibidas na maquina)
    const undelivered = await base44.asServiceRole.entities.AssetChatMessage.filter(
      { asset_id: asset.id, sender_role: 'admin', delivered_to_agent: false },
      'created_date',
      50
    );

    if (!undelivered || undelivered.length === 0) {
      return Response.json({ messages: [] }, { status: 200 });
    }

    // Marcar como entregues
    const messageIds = undelivered.map((m) => m.id);
    await base44.asServiceRole.entities.AssetChatMessage.bulkUpdate(
      messageIds.map((id) => ({ id, delivered_to_agent: true }))
    );

    // Atualizar heartbeat do ativo (presenca em tempo real)
    await base44.asServiceRole.entities.Asset.update(asset.id, {
      last_seen_at: new Date().toISOString(),
      status: 'online',
    });

    return Response.json({
      messages: undelivered.map((m) => ({
        id: m.id,
        content: m.content,
        author_name: m.author_name || 'TEC.IN MSP',
      })),
    }, { status: 200 });
  } catch (error) {
    return Response.json({ messages: [], error: error.message }, { status: 200 });
  }
});