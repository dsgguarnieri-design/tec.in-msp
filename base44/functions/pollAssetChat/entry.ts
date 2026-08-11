import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const LATEST_AGENT_VERSION = "4.1.0";

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ messages: [] }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);

    // Security: agent shared secret is mandatory (fail closed to prevent IDOR)
    const configuredSecret = Deno.env.get('AGENT_SHARED_SECRET');
    if (!configuredSecret) {
      return Response.json({ messages: [] }, { status: 200 });
    }
    const agentSecret = req.headers.get('x-agent-secret');
    if (!agentSecret || agentSecret !== configuredSecret) {
      return Response.json({ messages: [] }, { status: 200 });
    }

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
    const now = new Date().toISOString();

    // Buscar mensagens nao entregues (enviadas pelo admin, ainda nao exibidas na maquina)
    const undelivered = await base44.asServiceRole.entities.AssetChatMessage.filter(
      { asset_id: asset.id, sender_role: 'admin', delivered_to_agent: false },
      'created_date',
      50
    );

    // Verificar se o admin solicitou refresh do inventario (piggyback no poll de chat)
    // Isso garante que o refresh_requested seja limpo mesmo se a tarefa Check_Refresh nao estiver rodando
    const hasRefresh = asset.refresh_requested === true;
    const hasPendingUninstalls = Array.isArray(asset.pending_uninstalls) && asset.pending_uninstalls.length > 0;
    // Sempre atualizar heartbeat (mesmo sem mensagens) para manter o ativo online
    // Usar bulkUpdate para garantir que refresh_requested=false seja persistido
    const bulkRecord = {
      id: asset.id,
      last_seen_at: now,
      status: 'online',
    };
    if (hasRefresh || hasPendingUninstalls) {
      bulkRecord.refresh_requested = false;
      bulkRecord.pending_uninstalls = [];
    }
    await base44.asServiceRole.entities.Asset.bulkUpdate([bulkRecord]);

    // Marcar como entregue imediatamente apos o agente receber via poll.
    // Antes dependiamos do confirmChatDelivery (chamado pelo popup), mas quando
    // o agente roda como SYSTEM (sem GUI) o popup nunca aparece e a mensagem
    // ficava presa em "Pendente" para sempre. O agente ja recebeu a mensagem no
    // poll — o popup e uma camada de exibicao interna, nao precisa bloquear a confirmacao.
    if (undelivered && undelivered.length > 0) {
      try {
        await base44.asServiceRole.entities.AssetChatMessage.bulkUpdate(
          undelivered.map((m) => ({ id: m.id, delivered_to_agent: true }))
        );
      } catch (e) { /* nao bloquear o poll por erro de marcacao */ }
    }

    return Response.json({
      messages: (undelivered || []).map((m) => ({
        id: m.id,
        content: m.content,
        author_name: m.author_name || 'TEC.IN MSP',
      })),
      refresh: hasRefresh,
      pending_uninstalls: hasPendingUninstalls ? asset.pending_uninstalls.map((p) => p.name || p) : [],
    }, { status: 200 });
  } catch (error) {
    return Response.json({ messages: [], error: error.message }, { status: 200 });
  }
});