import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    // When called by the WhatsApp agent (anonymous users), fall back to service role
    const ctx = user ? base44 : base44.asServiceRole;

    const {
      clientId, clientName, clientCompany, clientEmail, clientPhone,
      sharedWith, category, priority, subject, description,
      userName, userEmail, userPhone, attachments, assetId,
    } = await req.json();

    if (!subject || !description || !clientId) {
      return Response.json({ success: false, error: 'Campos obrigatórios ausentes' }, { status: 200 });
    }

    if (!userEmail) {
      return Response.json({ success: false, error: 'E-mail do solicitante é obrigatório' }, { status: 200 });
    }

    const isAdminCreated = user && user.role === 'admin';
    let registeredUser = null;

    if (!isAdminCreated) {
      // STEP 1: Verify the requester's email matches a registered user
      const registeredUsers = await base44.asServiceRole.entities.User.filter({ email: userEmail });
      if (!registeredUsers || registeredUsers.length === 0) {
        return Response.json({
          success: false,
          error: 'CHAMADO REJEITADO: O e-mail "' + userEmail + '" NAO corresponde a nenhum usuario cadastrado no sistema. O chamado NAO foi criado. Avise o cliente que apenas usuarios com conta ativa no painel da TEC.IN MSP podem abrir chamados. Peca para o cliente confirmar o e-mail exato usado no cadastro.'
        }, { status: 200 });
      }
      registeredUser = registeredUsers[0];
    }

    // STEP 2: Verify the client (company) exists and is active
    let clientRecord = null;
    try {
      clientRecord = await base44.asServiceRole.entities.Client.get(clientId);
    } catch (e) {
      return Response.json({
        success: false,
        error: 'CHAMADO REJEITADO: A empresa informada nao foi encontrada no sistema. O chamado NAO foi criado.'
      }, { status: 200 });
    }

    if (!clientRecord) {
      return Response.json({
        success: false,
        error: 'CHAMADO REJEITADO: A empresa informada nao foi encontrada no sistema. O chamado NAO foi criado.'
      }, { status: 200 });
    }

    if (clientRecord.status && clientRecord.status === 'inactive') {
      return Response.json({
        success: false,
        error: 'CHAMADO REJEITADO: A empresa "' + clientRecord.name + '" esta marcada como inativa. O chamado NAO foi criado.'
      }, { status: 200 });
    }

    // STEP 3: Verify the requester's email is associated with the client
    const clientEmailNormalized = (clientRecord.email || '').toLowerCase().trim();
    const sharedWithList = clientRecord.shared_with || [];
    const requesterEmailNormalized = userEmail.toLowerCase().trim();

    const isClientEmail = clientEmailNormalized === requesterEmailNormalized;
    const isSharedWith = sharedWithList.some(e => (e || '').toLowerCase().trim() === requesterEmailNormalized);

    if (!isAdminCreated) {
      if (!isClientEmail && !isSharedWith) {
        return Response.json({
          success: false,
          error: 'CHAMADO REJEITADO: O e-mail "' + userEmail + '" esta cadastrado mas NAO esta vinculado a empresa "' + clientRecord.name + '". O chamado NAO foi criado. Peca para o cliente confirmar a empresa correta ou solicitar acesso ao administrador.'
        }, { status: 200 });
      }
    }

    // Generate unique ticket number: #YYYY-XXXXXX (last 6 chars of uuid)
    const year = new Date().toLocaleDateString("en-US", { timeZone: "America/Sao_Paulo", year: "numeric" });
    const seq = crypto.randomUUID().replace(/-/g, '').slice(-6).toUpperCase();
    const ticketNumber = `#${year}-${seq}`;

    // Create the ticket record
    const ticket = await ctx.entities.SupportTicket.create({
      client_id: clientId,
      ticket_number: ticketNumber,
      category: category || 'Outro',
      priority: priority || 'Média',
      subject,
      description,
      status: 'open',
      opened_by_name: userName || registeredUser?.full_name || registeredUser?.email || userEmail,
      opened_by_email: userEmail,
      opened_by_phone: userPhone || registeredUser?.phone || '',
      attachments: attachments || [],
      shared_with: sharedWith || sharedWithList,
      asset_id: assetId || '',
    });

    // Log ticket creation in history
    try {
      await base44.asServiceRole.entities.TicketHistory.create({
        ticket_id: ticket.id,
        ticket_number: ticketNumber,
        action: 'created',
        field: 'status',
        old_value: '',
        new_value: 'open',
        description: `Chamado criado — Categoria: ${category || 'Outro'} · Prioridade: ${priority || 'Média'} · Assunto: ${subject}`,
        user_name: userName || registeredUser?.full_name || registeredUser?.email || userEmail,
        user_email: userEmail,
        user_role: user ? user.role : 'client',
        shared_with: sharedWith || sharedWithList,
      });
    } catch (e) {
      // History logging failure should not block ticket creation
    }

    // Notify external email function: ticket_opened
    try {
      await fetch('https://app.base44.com/api/agents/6a4d89288dd55d4cb8d5d419/functions/sendTicketEmail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'ticket_opened',
          ticket_data: {
            ticket_id: ticket.id,
            ticket_number: ticketNumber,
            subject,
            description,
            category: category || 'Outro',
            priority: priority || 'Média',
            status: 'open',
            service_type: null,
            assigned_technician: null,
            satisfaction_rating: null,
            opened_by_name: userName || registeredUser?.full_name || registeredUser?.email || userEmail,
            opened_by_email: userEmail,
            opened_by_phone: userPhone || '',
            client_name: clientRecord.name,
            client_company: clientRecord.company,
            created_date: ticket.created_date,
          },
        }),
      });
    } catch (e) {
      // Email notification failure should not block ticket creation
    }

    // Send notification email
    const body = `Novo chamado de suporte aberto pelo painel do cliente:

TICKET: ${ticketNumber}

CLIENTE: ${clientRecord.name || clientName || '—'}
EMPRESA: ${clientRecord.company || clientCompany || '—'}
E-MAIL DO CLIENTE: ${clientRecord.email || clientEmail || '—'}
TELEFONE DO CLIENTE: ${clientRecord.phone || clientPhone || '—'}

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
        subject: `[${ticketNumber}] ${priority ? `[${priority}] ` : ''}${subject} — ${clientRecord.name || clientName || 'Cliente'}`,
        text: body,
      }),
    });

    if (!resendResponse.ok) {
      const errText = await resendResponse.text();
      return Response.json({ success: false, error: 'Falha no envio do e-mail: ' + errText }, { status: 200 });
    }

    // Send confirmation email to the client who opened the ticket
    const clientBody = `Olá${userName ? ', ' + userName : ''},

Seu chamado foi registrado com sucesso no sistema da TEC.IN MSP.

TICKET: ${ticketNumber}
ASSUNTO: ${subject}
PRIORIDADE: ${priority || 'Média'}
CATEGORIA: ${category || 'Outro'}

DESCRICAO:
${description}

---
Voce recebera atualizacoes por e-mail conforme o status do seu chamado for alterado.
Acompanhe pelo painel do cliente ou pelo aplicativo mobile da TEC.IN MSP.
`;

    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'TEC.IN MSP <noreply@tecinmsp.com.br>',
          to: userEmail,
          subject: `[${ticketNumber}] Chamado registrado — ${subject}`,
          text: clientBody,
        }),
      });
    } catch (e) {
      // Client email failure should not block ticket creation
    }

    return Response.json({ success: true, ticket_id: ticket.id, ticket_number: ticketNumber });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});