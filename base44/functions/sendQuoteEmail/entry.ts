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

    const { name, email, phone, company, platform, dataRange, hosts, details } = await req.json();

    if (!name || !email || !phone) {
      return Response.json({ error: 'Campos obrigatórios ausentes' }, { status: 400 });
    }

    const body = `Nova solicitação de orçamento de backup:

Cliente: ${name}
Empresa: ${company || "—"}
E-mail: ${email}
Telefone: ${phone}

Plataforma para backup: ${platform || "—"}
Volume de dados: ${dataRange || "—"}
Número de hosts/dispositivos: ${hosts || "—"}

Detalhes adicionais:
${details || "—"}
`;

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'TEC.IN MSP <noreply@tecinmsp.com.br>',
        to: 'contato@tecinmsp.com.br',
        subject: `Solicitação de Orçamento — ${name}`,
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