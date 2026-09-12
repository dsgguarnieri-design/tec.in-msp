import { secrets } from "base44:runtime";

export default async function(req) {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const { service, name, email, phone, company, platform, dataRange, hosts, details } = await req.json();

    if (!name || !email || !phone || !service) {
      return Response.json({ error: 'Campos obrigatórios ausentes' }, { status: 400 });
    }

    const body = `Nova solicitação de orçamento:

Serviço de interesse: ${service}
Cliente: ${name}
Empresa: ${company || "—"}
E-mail: ${email}
Telefone: ${phone}

Plataforma / ambiente: ${platform || "—"}
Volume de dados: ${dataRange || "—"}
Número de hosts/dispositivos: ${hosts || "—"}

Detalhes adicionais:
${details || "—"}
`;

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${secrets.get("RESEND_API_KEY")}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'TEC.IN MSP <noreply@tecinmsp.com.br>',
        to: 'contato@tecinmsp.com.br',
        subject: `Orçamento ${service} — ${name}`,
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
}