import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 });
    if (user.role !== 'admin' && user.role !== 'gestor') return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });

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

    // Strip messages to keep the list response lightweight — messages are
    // loaded on demand via getAgentConversation when a conversation is opened.
    const light = (conversations || []).map((c) => {
      const msgs = c.messages || [];
      const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
      const waFrom = msgs.find((m) => m.additional_message_params?.whatsapp_from)?.additional_message_params?.whatsapp_from;
      return {
        id: c.id,
        created_date: c.created_date,
        updated_date: c.updated_date,
        agent_name: c.agent_name,
        title: c.title,
        whatsapp_from: waFrom || null,
        message_count: msgs.length,
        preview: lastMsg?.content?.slice(0, 100) || "",
        preview_role: lastMsg?.role || "",
      };
    });

    return Response.json({ conversations: light });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});