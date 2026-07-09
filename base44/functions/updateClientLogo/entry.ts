import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { client_id, logo_url } = await req.json();
    if (!client_id || !logo_url) {
      return Response.json({ error: 'client_id e logo_url são obrigatórios' }, { status: 400 });
    }

    // Fetch the client using service role to bypass RLS for the read check
    const client = await base44.asServiceRole.entities.Client.get(client_id);

    // Verify the user has access to this client
    const isAdmin = user.role === 'admin';
    const isCreator = client.created_by === user.email;
    const isShared = (client.shared_with || []).includes(user.email);

    if (!isAdmin && !isCreator && !isShared) {
      return Response.json({ error: 'Sem permissão para alterar o logo desta empresa' }, { status: 403 });
    }

    // Update only the logo_url using service role to bypass RLS
    const updated = await base44.asServiceRole.entities.Client.update(client_id, { logo_url });

    return Response.json({ success: true, client: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});