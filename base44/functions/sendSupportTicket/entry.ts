import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    // When called by the WhatsApp agent (anonymous users), fall back to service role
    const ctx = user ? base44 : base44.asServiceRole;

    const {
      clientId, clientName, clientCompany, clientEmail, clientPhone,
      sharedWith, category, priority, subject, description,
      userName, userEmail, userPhone, attachments,
    } = await req.json();

    if (!subject || !description || !clientId) {
      return Response.json({ error: 'Campos obrigatórios ausentes' }, { status: 400 });
    }

    if (!userEmail) {
      return Response.json({ error: 'E-mail do solicitante é obrigatório' }, { status: 400 });
    }

    // Verify that the requester's email matches a registered user in the system
    const registeredUsers = await base44.asServiceRole.entities.User.filter({ email: userEmail });
    if (!registeredUsers || registeredUsers.length === 0) {
      return Response.json({
        error: 'O e-mail informado não corresponde a um usuário cadastrado no sistema. Apenas usuários registrados podem abrir chamados. Peça ao cliente para confirmar o e-mail usado no cadastro.'
      }, { status: 403 });
    }

    const registeredUser = registeredUsers[0];

    // Generate unique ticket number: TEC-YYYY-XXXXXX (last 6 chars of uuid)
    const year = new Date().getFullYear();
    const seq = crypto.randomUUID().replace(/-/g, '').slice(-6).toUpperCase();
    const ticketNumber = `TEC-${year}-${seq}`;

    // Create the ticket record — opened_by_email links to the registered user so they can see it in the panel
    const ticket = await ctx.entities.SupportTicket.create({
      client_id: clientId,
      ticket_number: ticketNumber,
      category: category || 'Outro',
      priority: priority || 'Média',
      subject,
      description,
      status: 'open',
      opened_by_name: userName || registeredUser.full_name || registeredUser.email,
      opened_by_email: userEmail,
      opened_by_phone: userPhone || registeredUser.phone || '',
      attachments: attachments || [],
      shared_with: sharedWith || [],
    });

    // Send notification email
    const body = `Novo chamado de suporte aberto pelo painel do cliente:

TICKET: ${ticketNumber}

CLIENTE: ${clientName || '—'}
EMPRESA: ${clientCompany || '—'}
E-MAIL DO CLIENTE: ${clientEmail || '—'}
TELEFONE DO CLIENTE: ${clientPhone || '—'}

ABERTO POR: ${userName || '—'}
E-MAIL DO SOLICITANTE: ${userEmail || '—'}
TELEFONE DO SOLICITANTE: ${userPhone || '—'}

CATEGORIA: ${category || '—'}
PRIORIDADE: ${priority || '—'}
ASSUNTO: ${subject}

DESCRIÇÃO:
${description}

---
Acesse o painel do cliente para responder este chamado.
`;

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'TEC.IN MSP <noreply@tecinmsp.com.br>',
        to: 'suporte@tecinmsp.com.br',
        subject: `[${ticketNumber}] ${priority ? `[${priority}] ` : ''}${subject} — ${clientName || 'Cliente'}`,
        text: body,
      }),
    });

    if (!resendResponse.ok) {
      const errText = await resendResponse.text();
      return Response.json({ error: 'Falha no envio do e-mail: ' + errText }, { status: 502 });
    }

    return Response.json({ success: true, ticket_id: ticket.id, ticket_number: ticketNumber });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});