import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 });
    if (user.role !== 'admin' && user.role !== 'gestor') return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });

    const body = await req.json();
    const { conversationId } = body;
    if (!conversationId) return Response.json({ error: 'ID da conversa é obrigatório' }, { status: 400 });

    const conversation = await base44.agents.getConversation(conversationId);

    return Response.json({ conversation });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});