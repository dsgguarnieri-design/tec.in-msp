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

    const { hostname, client_id, content, author_name } = await req.json();

    if (!hostname || !client_id || !content) {
      return Response.json({ success: false, error: 'hostname, client_id e content sao obrigatorios' }, { status: 200 });
    }

    // Encontrar o ativo pelo hostname + client_id
    const existing = await base44.asServiceRole.entities.Asset.filter({ client_id, hostname });
    if (!existing || existing.length === 0) {
      return Response.json({ success: false, error: 'Ativo nao encontrado' }, { status: 200 });
    }

    const asset = existing[0];

    // Criar mensagem do agente (resposta da maquina)
    await base44.asServiceRole.entities.AssetChatMessage.create({
      asset_id: asset.id,
      content,
      sender_role: 'agent',
      author_name: author_name || 'Usuario',
      delivered_to_agent: true,
    });

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});