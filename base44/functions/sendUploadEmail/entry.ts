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

    const { clientName, authorName, fileName, description } = await req.json();

    if (!clientName || !fileName) {
      return Response.json({ error: 'Campos obrigatórios ausentes' }, { status: 400 });
    }

    const body = `Novo upload de arquivo no cliente: ${clientName}

Autor: ${authorName || 'Usuário'}

Arquivo: ${fileName}
${description ? `Descrição: ${description}` : ''}

Acesse o painel da intranet para visualizar.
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
        subject: `Novo upload no cliente: ${clientName}`,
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