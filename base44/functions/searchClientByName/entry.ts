import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Nao autorizado' }, { status: 401 });
    }
    const { searchName } = await req.json();

    if (!searchName || !searchName.trim()) {
      return Response.json({ error: 'Nome da empresa é obrigatório' }, { status: 400 });
    }

    // Buscar todos os clientes ativos e filtrar por nome (case-insensitive)
    const allClients = await base44.asServiceRole.entities.Client.filter({ status: 'active' }, '-created_date', 500);

    const normalized = searchName.toLowerCase().trim();
    const matches = allClients
      .filter(c => (c.name || '').toLowerCase().includes(normalized) || (c.company || '').toLowerCase().includes(normalized))
      .map(c => ({
        id: c.id,
        name: c.name,
        company: c.company || c.name,
        status: c.status,
      }));

    // NUNCA retornar e-mails, shared_with, telefone ou qualquer dado sensível
    return Response.json({ clients: matches });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});