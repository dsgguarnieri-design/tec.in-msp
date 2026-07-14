import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);

    const { userEmail } = await req.json();

    if (!userEmail) {
      return Response.json({ success: false, error: 'E-mail e obrigatorio' }, { status: 200 });
    }

    const normalizedEmail = userEmail.toLowerCase().trim();

    // Search for the user in the User entity
    const users = await base44.asServiceRole.entities.User.filter({ email: normalizedEmail });

    if (!users || users.length === 0) {
      return Response.json({
        success: false,
        exists: false,
        error: 'E-MAIL NAO CADASTRADO: O e-mail "' + userEmail + '" NAO existe na base de usuarios do sistema. Apenas usuarios com conta ativa no painel da TEC.IN MSP podem abrir chamados. Peca para o cliente confirmar o e-mail exato usado no cadastro. NAO tente abrir o chamado.'
      }, { status: 200 });
    }

    const foundUser = users[0];

    // Find associated clients (where email matches client.email or is in client.shared_with)
    const allClients = await base44.asServiceRole.entities.Client.list('-created_date', 500);
    const associatedClients = (allClients || [])
      .filter(c => c.status !== 'inactive')
      .filter(c =>
        (c.email || '').toLowerCase().trim() === normalizedEmail ||
        (c.shared_with || []).some(e => (e || '').toLowerCase().trim() === normalizedEmail)
      )
      .map(c => ({ id: c.id, name: c.name, company: c.company || c.name }));

    return Response.json({
      success: true,
      exists: true,
      user_name: foundUser.full_name || foundUser.email,
      user_email: foundUser.email,
      clients: associatedClients
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});