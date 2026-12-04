import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { secrets } from 'base44:runtime';

const ROLE_LABELS = {
  admin: 'Administrador',
  gestor: 'Gestor',
  tecnico: 'Técnico',
  user: 'Usuário',
};

const FALLBACK_REGISTER_URL = 'https://tecinmsp.com.br/register';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Acesso restrito a administradores' }, { status: 403 });

    const body = await req.json();
    const email = (body?.email || '').trim().toLowerCase();
    const role = (body?.role || 'user').trim();
    const clientName = (body?.clientName || '').trim();
    const appUrlRaw = (body?.appUrl || '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: 'E-mail inválido' }, { status: 400 });
    }

    // Usa apenas a origem do domínio pelo qual o admin acessou o painel
    let registerUrl = FALLBACK_REGISTER_URL;
    try {
      registerUrl = new URL(appUrlRaw).origin + '/register';
    } catch (_) { /* mantém o fallback do domínio de produção */ }

    const roleLabel = ROLE_LABELS[role] || 'Usuário';

    const text = `Olá!

Você foi convidado(a) para acessar a plataforma de gestão de TI da TEC.IN MSP.

Perfil de acesso: ${roleLabel}${clientName ? `\nEmpresa vinculada: ${clientName}` : ''}

Para criar sua senha e ativar o acesso, acesse o link abaixo:
${registerUrl}

Importante: utilize exatamente este e-mail (${email}) no cadastro — o convite está vinculado a ele. Após criar a conta, você receberá um código de verificação por e-mail para concluir o acesso.

Qualquer dúvida, responda este e-mail ou fale com a gente pelo WhatsApp: https://wa.me/551931991671

Atenciosamente,
Douglas Guarnieri
Founder | Cloud & Infrastructure Solutions
TEC.IN MSP
douglas.guarnieri@tecinmsp.com.br`;

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${secrets.get('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'TEC.IN MSP <noreply@tecinmsp.com.br>',
        to: email,
        subject: 'Seu acesso à plataforma TEC.IN MSP',
        text,
      }),
    });

    if (!resendResponse.ok) {
      const errText = await resendResponse.text();
      return Response.json({ error: 'Falha no envio: ' + errText }, { status: 502 });
    }

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}