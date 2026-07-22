import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ success: false, error: 'Unauthorized' }, { status: 200 });
    }
    if (user.role !== 'admin') {
      return Response.json({ success: false, error: 'Acesso negado' }, { status: 200 });
    }

    const { to, toName, role, companyName, appUrl } = await req.json();

    if (!to || !toName || !role || !appUrl) {
      return Response.json({ success: false, error: 'Campos obrigatórios: to, toName, role, appUrl' }, { status: 200 });
    }

    const isGestor = role === 'gestor';
    const guidePath = isGestor ? '/guia-gestor' : '/guia-usuario';
    const productionDomain = 'https://tecinmsp.com.br';
    const guideUrl = `${productionDomain}${guidePath}`;
    const loginUrl = `${productionDomain}/login`;
    const guideLabel = isGestor ? 'Guia do Gestor' : 'Guia do Usuário';

    // Security: escape HTML to prevent injection in email template
    const escapeHtml = (str) => {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    };
    const safeName = escapeHtml(toName);
    const safeCompany = escapeHtml(companyName);

    const subject = isGestor
      ? 'Novo Painel de Chamados TEC.IN — Acesso para Gestores'
      : 'Novo Painel de Chamados TEC.IN — Acesso para Usuários';

    const features = isGestor
      ? `
        <ul style="margin:0 0 20px 0;padding-left:20px;color:#475569;font-size:15px;line-height:1.8;">
          <li>Visualizar e gerenciar <strong>todos os chamados da empresa</strong> em um só lugar</li>
          <li>Filtrar por status, período, usuário e gerar relatórios em <strong>PDF e CSV</strong></li>
          <li><strong>Agente de IA pelo WhatsApp</strong> — abra chamados sem entrar no painel</li>
          <li>Notas internas entre a equipe técnica (invisíveis ao cliente)</li>
          <li>Histórico completo de alterações de cada chamado</li>
        </ul>
      `
      : `
        <ul style="margin:0 0 20px 0;padding-left:20px;color:#475569;font-size:15px;line-height:1.8;">
          <li>Abrir chamados com <strong>anexos</strong> (fotos, vídeos, prints)</li>
          <li>Acompanhar o <strong>status</strong> de cada chamado em tempo real</li>
          <li>Conversar diretamente com o técnico de suporte</li>
          <li>Avaliar o atendimento e reabrir chamados quando necessário</li>
        </ul>
      `;

    const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);">

        <!-- Header -->
        <tr>
          <td style="background:#1e3a50;padding:32px 40px;text-align:center;">
            <h1 style="margin:0 0 8px 0;color:#ffffff;font-size:22px;font-weight:700;">Novo Painel de Chamados</h1>
            <p style="margin:0;color:#94a3b8;font-size:13px;letter-spacing:1px;">TEC.IN MSP · Sentix IA</p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:32px 40px;">
            <p style="margin:0 0 16px 0;color:#1e3a50;font-size:18px;font-weight:600;">Olá, ${safeName}!</p>

            <p style="margin:0 0 16px 0;color:#475569;font-size:15px;line-height:1.7;">
              Você está recebendo este e-mail como <strong style="color:#e64729;">${isGestor ? 'Gestor' : 'Colaborador'}</strong>
              ${companyName ? ` da empresa <strong style="color:#1e3a50;">${safeCompany}</strong>` : ''}.
              ${isGestor
                ? 'Como gestor, você terá acesso administrativo para visualizar e gerenciar todos os chamados da empresa.'
                : 'Como colaborador, você poderá abrir chamados de suporte e acompanhar o atendimento da sua empresa.'}
            </p>

            <p style="margin:0 0 16px 0;color:#475569;font-size:15px;line-height:1.7;">
              Estamos felizes em anunciar o lançamento da nossa nova plataforma de chamados, a
              <strong style="color:#1e3a50;">Sentix IA</strong>${companyName ? ` para a empresa <strong style="color:#1e3a50;">${safeCompany}</strong>` : ''}.
              A partir de agora, todo o suporte técnico da TEC.IN será centralizado nesta plataforma,
              trazendo mais agilidade, organização e transparência para o atendimento.
            </p>

            <p style="margin:0 0 12px 0;color:#1e3a50;font-size:15px;font-weight:600;">O que você terá acesso:</p>
            ${features}

            <div style="background:#fff7ed;border-left:4px solid #e64729;border-radius:6px;padding:16px 20px;margin:0 0 24px 0;">
              <p style="margin:0;color:#1e3a50;font-size:14px;line-height:1.6;">
                <strong style="color:#e64729;">Atenção:</strong> Em breve você receberá um <strong>e-mail de convite</strong>
                com o link para criar sua conta. Ao receber, clique no link e <strong>defina sua senha</strong>
                para acessar o painel.
              </p>
            </div>

            <p style="margin:0 0 8px 0;color:#1e3a50;font-size:15px;font-weight:600;">Como acessar após o convite:</p>
            <ol style="margin:0 0 24px 0;padding-left:20px;color:#475569;font-size:15px;line-height:1.8;">
              <li>Abra o e-mail de convite e clique no link de cadastro</li>
              <li>Defina sua senha de acesso</li>
              <li>Acesse o painel pelo endereço: <a href="${loginUrl}" style="color:#e64729;font-weight:600;">${loginUrl}</a></li>
            </ol>

            <!-- CTA Guides -->
            <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px 0;">
              <tr>
                <td style="background:#1e3a50;border-radius:8px;padding:20px;text-align:center;">
                  <p style="margin:0 0 16px 0;color:#ffffff;font-size:14px;">📖 Consulte o guia de uso da plataforma:</p>
                  <div style="display:flex;flex-direction:column;gap:10px;align-items:center;">
                    ${isGestor ? `
                    <a href="${productionDomain}/guia-gestor" style="display:inline-block;background:#e64729;color:#ffffff;text-decoration:none;padding:12px 32px;border-radius:6px;font-size:14px;font-weight:600;">
                      Guia do Gestor
                    </a>
                    <a href="${productionDomain}/guia-usuario" style="display:inline-block;background:#ffffff;color:#1e3a50;text-decoration:none;padding:12px 32px;border-radius:6px;font-size:14px;font-weight:600;border:1px solid #e2e8f0;">
                      Guia do Usuário
                    </a>
                    ` : `
                    <a href="${productionDomain}/guia-usuario" style="display:inline-block;background:#e64729;color:#ffffff;text-decoration:none;padding:12px 32px;border-radius:6px;font-size:14px;font-weight:600;">
                      Guia do Usuário
                    </a>
                    `}
                  </div>
                  ${isGestor ? `
                  <p style="margin:12px 0 0 0;color:#94a3b8;font-size:12px;">O guia do gestor contém informações administrativas avançadas.<br>O guia do usuário explica como a sua equipe deve abrir e acompanhar chamados.</p>
                  ` : ''}
                </td>
              </tr>
            </table>

            <p style="margin:0 0 8px 0;color:#475569;font-size:14px;line-height:1.6;">
              Em caso de dúvidas, nossa equipe está à disposição para ajudar.
            </p>
            <p style="margin:0;color:#475569;font-size:14px;line-height:1.6;">
              Atenciosamente,<br>
              <strong style="color:#1e3a50;">Equipe TEC.IN MSP</strong>
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:24px 40px;text-align:center;">
            <p style="margin:0 0 4px 0;color:#94a3b8;font-size:12px;">TEC.IN MSP · Suporte Técnico Gerenciado</p>
            <p style="margin:0;color:#94a3b8;font-size:12px;">Sentix IA — Plataforma Inteligente de Gestão de TI</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'TEC.IN MSP <noreply@tecinmsp.com.br>',
        to: to,
        subject: subject,
        html: html,
      }),
    });

    if (!resendResponse.ok) {
      const errText = await resendResponse.text();
      return Response.json({ success: false, error: 'Falha no envio: ' + errText }, { status: 200 });
    }

    const result = await resendResponse.json();
    return Response.json({ success: true, id: result.id });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});