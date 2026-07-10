import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });

    const url = new URL(req.url);
    let agentName = url.searchParams.get('agent_name');

    // Also try reading from body
    if (!agentName) {
      try {
        const body = await req.json();
        agentName = body?.agent_name || null;
      } catch {}
    }

    const filterParams = {
      sort: '-created_date',
      limit: 100,
    };
    if (agentName) {
      filterParams.q = { agent_name: agentName };
    }

    // User-scoped (admin) method is the one that returns WhatsApp conversations
    const conversations = await base44.agents.listConversations(filterParams);

    return Response.json({ conversations: conversations || [] });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});