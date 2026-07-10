import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });

    const url = new URL(req.url);
    const agentName = url.searchParams.get('agent_name') || 'support_agent';

    const conversations = await base44.asServiceRole.agents.listConversations({
      q: { agent_name: agentName },
      sort: '-created_date',
      limit: 100,
    });

    return Response.json({ conversations: conversations || [] });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});