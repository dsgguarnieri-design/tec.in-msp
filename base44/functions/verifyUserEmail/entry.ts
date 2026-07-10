import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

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
        error: 'E-MAIL NAO CADASTRADO: O e-mail "' + userEmail + '" NAO existe na base de usuarios do sistema. O chamado NAO pode ser aberto. Apenas usuarios com conta ativa no painel da TEC.IN MSP podem abrir chamados. Peca para o cliente confirmar o e-mail exato usado no cadastro. NAO tente abrir o chamado.'
      }, { status: 200 });
    }

    const foundUser = users[0];

    return Response.json({
      success: true,
      exists: true,
      user_name: foundUser.full_name || foundUser.email,
      user_email: foundUser.email
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});