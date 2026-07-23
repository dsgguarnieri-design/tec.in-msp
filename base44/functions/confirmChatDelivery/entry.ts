import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);

    // Security: agent shared secret is mandatory (fail closed to prevent IDOR)
    const configuredSecret = Deno.env.get('AGENT_SHARED_SECRET');
    if (!configuredSecret) {
      return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
    }
    const agentSecret = req.headers.get('x-agent-secret');
    if (!agentSecret || agentSecret !== configuredSecret) {
      return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
    }

    const { message_ids } = await req.json();

    if (!message_ids || !Array.isArray(message_ids) || message_ids.length === 0) {
      return Response.json({ success: false, error: 'message_ids é obrigatório' }, { status: 200 });
    }

    // Marcar mensagens como entregues ao agente (popup foi exibido na maquina)
    await base44.asServiceRole.entities.AssetChatMessage.bulkUpdate(
      message_ids.map((id) => ({ id, delivered_to_agent: true }))
    );

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});