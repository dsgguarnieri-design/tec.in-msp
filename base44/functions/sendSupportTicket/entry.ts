import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

async function getCompanyManagerEmails(base44, clientRecord) {
  const companyEmails = new Set([
    normalizeEmail(clientRecord?.email),
    ...(clientRecord?.shared_with || []).map(normalizeEmail),
  ].filter(Boolean));

  if (companyEmails.size === 0) return [];

  const users = await base44.asServiceRole.entities.User.list('-created_date', 1000);
  return Array.from(new Set(
    users
      .filter((listedUser) => listedUser.role === 'gestor' && companyEmails.has(normalizeEmail(listedUser.email)))
      .map((listedUser) => normalizeEmail(listedUser.email))
      .filter(Boolean)
  ));
}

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
      category, priority, subject, description,
      userName, userEmail, userPhone, attachments, assetId, scheduledDate,
    } = await req.json();

    if (!subject || !description || (!clientId && !clientCompany && !clientName)) {
      return Response.json({ success: false, error: 'Campos obrigatórios ausentes' }, { status: 200 });
    }

    if (!userEmail) {
      return Response.json({ success: false, error: 'E-mail do solicitante é obrigatório' }, { status: 200 });
    }

    const isAdminCreated = user && user.role === 'admin';
    let registeredUser = null;

    if (user && !isAdminCreated && normalizeEmail(user.email) !== normalizeEmail(userEmail)) {
      return Response.json({
        success: false,
        error: 'CHAMADO REJEITADO: o e-mail do solicitante deve ser o mesmo da conta autenticada.'
      }, { status: 403 });
    }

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

    // Somente gestores vinculados a esta empresa recebem acesso aos chamados
    // de todos os colaboradores. Usuários comuns acessam exclusivamente os
    // chamados em que opened_by_email corresponde à própria conta.
    // STEP 2: Verify the client (company) exists and is active
    // Chamadas anônimas (agente WhatsApp) resolvem a empresa pelo NOME
    // informado pelo cliente — o ID nunca foi exposto publicamente e o
    // vínculo e-mail<->empresa é validado no STEP 3
    let clientRecord = null;
    try {
      if (clientId) {
        clientRecord = await base44.asServiceRole.entities.Client.get(clientId);
      } else {
        const companyName = String(clientCompany || clientName || '').toLowerCase().trim();
        const allClients = await base44.asServiceRole.entities.Client.list('-created_date', 500);
        const matches = (allClients || [])
          .filter(c => (c.name || '').toLowerCase().trim() === companyName)
          .filter(c => c.status !== 'inactive');
        if (matches.length === 0) {
          return Response.json({
            success: false,
            error: 'CHAMADO REJEITADO: A empresa informada nao foi encontrada no sistema. O chamado NAO foi criado. Peca para o cliente confirmar o nome exato da empresa cadastrada.'
          }, { status: 200 });
        }
        if (matches.length > 1) {
          return Response.json({
            success: false,
            error: 'CHAMADO REJEITADO: Ha mais de uma empresa com este nome. Peca para o cliente confirmar o nome exato da empresa cadastrada. O chamado NAO foi criado.'
          }, { status: 200 });
        }
        clientRecord = matches[0];
      }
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

    // Somente gestores vinculados a esta empresa recebem acesso aos chamados
    // de todos os colaboradores. Usuários comuns acessam exclusivamente os
    // chamados em que opened_by_email corresponde à própria conta.
    const managerEmails = await getCompanyManagerEmails(base44, clientRecord);
    const historyAudience = Array.from(new Set([
      ...managerEmails,
      requesterEmailNormalized,
    ].filter(Boolean)));

    // STEP 4: Re-upload attachments to permanent storage (WhatsApp media URLs expire)
    const processedAttachments = [];
    if (Array.isArray(attachments) && attachments.length > 0) {
      for (const att of attachments) {
        try {
          const fileUrl = att.file_url || att.url || att;
          const fileName = att.file_name || att.name || `anexo_${processedAttachments.length + 1}`;
          const fileType = att.file_type || att.type || att.mime_type || '';

          if (!fileUrl || typeof fileUrl !== 'string') {
            continue;
          }

          // Download the file from the temporary URL
          const fileResponse = await fetch(fileUrl, { method: 'GET' });
          if (!fileResponse.ok) {
            console.error(`[ATTACHMENT] Failed to download: ${fileUrl} — ${fileResponse.status}`);
            continue;
          }

          const blob = await fileResponse.blob();
          // Determine content type and extension
          const contentType = fileType || blob.type || 'application/octet-stream';
          // Ensure file has an extension
          let finalName = fileName;
          const hasExt = /\.[a-zA-Z0-9]{2,5}$/.test(finalName);
          if (!hasExt) {
            const ext = contentType.split('/')[1] || 'bin';
            finalName = `${finalName}.${ext}`;
          }

          // Create a File object for UploadFile integration
          const fileObj = new File([blob], finalName, { type: contentType });

          // Upload to permanent storage
          const uploadResult = await base44.asServiceRole.integrations.Core.UploadFile({ file: fileObj });

          if (uploadResult && uploadResult.file_url) {
            processedAttachments.push({
              file_url: uploadResult.file_url,
              file_name: finalName,
              file_type: contentType,
            });
          }
        } catch (attErr) {
          console.error(`[ATTACHMENT] Error processing attachment: ${attErr.message}`);
        }
      }
    }

    // Data agendada para execução — o SLA só conta a partir dela
    let scheduledDateIso = null;
    if (scheduledDate) {
      const parsed = new Date(scheduledDate);
      if (!Number.isNaN(parsed.getTime())) scheduledDateIso = parsed.toISOString();
    }

    // Generate unique ticket number: #YYYY-XXXXXX (last 6 chars of uuid)
    const year = new Date().toLocaleDateString("en-US", { timeZone: "America/Sao_Paulo", year: "numeric" });
    const seq = crypto.randomUUID().replace(/-/g, '').slice(-6).toUpperCase();
    const ticketNumber = `#${year}-${seq}`;

    // Create the ticket record
    const ticket = await ctx.entities.SupportTicket.create({
      client_id: clientRecord.id,
      ticket_number: ticketNumber,
      category: category || 'Outro',
      priority: priority || 'Média',
      subject,
      description,
      status: 'open',
      opened_by_name: userName || registeredUser?.full_name || registeredUser?.email || userEmail,
      opened_by_email: userEmail,
      opened_by_phone: userPhone || registeredUser?.phone || '',
      attachments: processedAttachments,
      shared_with: managerEmails,
      asset_id: assetId || '',
      scheduled_date: scheduledDateIso || '',
      // Chamado criado pelo admin → não lido para o cliente.
      // Chamado criado pelo cliente → não lido para admin E gestor/técnico.
      ...(isAdminCreated
        ? { unread_count_client: 1 }
        : { unread_count_admin: 1, unread_count_gestor: 1 }),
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
        requester_email: requesterEmailNormalized,
        user_role: user ? user.role : 'client',
        shared_with: historyAudience,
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
            scheduled_date: scheduledDateIso,
          },
        }),
      });
    } catch (e) {
      // Email notification failure should not block ticket creation
    }

    // Send notification email
    const attachmentInfo = processedAttachments.length > 0
      ? `\nANEXOS (${processedAttachments.length}):\n${processedAttachments.map(a => `- ${a.file_name} (${a.file_type})`).join('\n')}\n`
      : '';

    const adminTicketUrl = `https://tecinmsp.com.br/intranet/clientes/${clientRecord.id}?ticket=${ticket.id}`;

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
AGENDADO PARA: ${scheduledDateIso ? new Date(scheduledDateIso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—'}${scheduledDateIso ? ' (o SLA conta a partir desta data)' : ''}
ASSUNTO: ${subject}

DESCRIÇÃO:
${description}
${attachmentInfo}
---
Acesse o chamado diretamente pelo link:
${adminTicketUrl}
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
    const clientTicketUrl = `https://tecinmsp.com.br/intranet/clientes/${clientRecord.id}?ticket=${ticket.id}`;
    const clientBody = `Olá${userName ? ', ' + userName : ''},

Seu chamado foi registrado com sucesso no sistema da TEC.IN MSP.

TICKET: ${ticketNumber}
ASSUNTO: ${subject}
PRIORIDADE: ${priority || 'Média'}
CATEGORIA: ${category || 'Outro'}
AGENDADO PARA: ${scheduledDateIso ? new Date(scheduledDateIso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '— (atendimento o quanto antes)'}

DESCRICAO:
${description}

---
Acompanhe e responda este chamado diretamente pelo link:
${clientTicketUrl}

Voce também recebera atualizacoes por e-mail conforme o status do seu chamado for alterado.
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

    return Response.json({ success: true, ticket_id: ticket.id, ticket_number: ticketNumber, attachments_count: processedAttachments.length });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});