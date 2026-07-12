import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);

    if (!user) {
      return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });
    }
    if (user.role !== 'admin') {
      return Response.json({ success: false, error: 'Acesso restrito a administradores' }, { status: 200 });
    }

    const { client_id } = await req.json();
    if (!client_id) {
      return Response.json({ success: false, error: 'client_id é obrigatório' }, { status: 200 });
    }

    const externalResponse = await fetch('https://elio-b8d5d419.base44.app/functions/generateAgentScript', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id }),
    });

    if (!externalResponse.ok) {
      const errText = await externalResponse.text();
      return Response.json({ success: false, error: 'Falha ao gerar script: ' + errText }, { status: 200 });
    }

    const contentType = externalResponse.headers.get('content-type') || '';
    let scriptText = '';

    if (contentType.includes('application/json')) {
      const data = await externalResponse.json();
      scriptText = data.script || data.content || data.data || (typeof data === 'string' ? data : JSON.stringify(data));
    } else {
      scriptText = await externalResponse.text();
    }

    return Response.json({ success: true, script: scriptText });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});