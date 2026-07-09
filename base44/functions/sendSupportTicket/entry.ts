import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { clientName, clientCompany, clientEmail, clientPhone, category, priority, subject, description, userName, userEmail } = await req.json();

    if (!subject || !description) {
      return Response.json({ error: 'Campos obrigatórios ausentes' }, { status: 400 });
    }

    const body = `Novo chamado de suporte aberto pelo painel do cliente:

CLIENTE: ${clientName || "—"}
EMPRESA: ${clientCompany || "—"}
E-MAIL DO CLIENTE: ${clientEmail || "—"}
TELEFONE: ${clientPhone || "—"}

ABERTO POR: ${userName || "—"} (${userEmail || "—"})

CATEGORIA: ${category || "—"}
PRIORIDADE: ${priority || "—"}
ASSUNTO: ${subject}

DESCRIÇÃO:
${description}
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
        subject: `[Chamado] ${priority ? `[${priority}] ` : ""}${subject} — ${clientName || "Cliente"}`,
        text: body,
      }),
    });

    if (!resendResponse.ok) {
      const errText = await resendResponse.text();
      return Response.json({ error: 'Falha no envio: ' + errText }, { status: 502 });
    }

    const result = await resendResponse.json();
    return Response.json({ success: true, id: result.id });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});