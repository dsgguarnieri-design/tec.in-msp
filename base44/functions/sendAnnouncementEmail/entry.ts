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
    const registerUrl = `${productionDomain}/register`;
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
      ? 'Seu acesso ao SENTIX AI — Guia do Gestor'
      : 'Seu acesso ao SENTIX AI — Guia do Usuário';

    const features = isGestor
      ? `
        <ul style="margin:0 0 20px 0;padding-left:20px;color:#475569;font-size:15px;line-height:1.8;">
          <li>Acompanhar <strong>todos os chamados das empresas autorizadas</strong>, com filtros e relatórios</li>
          <li>Gerenciar <strong>patrimônio e TI Verde</strong>, conforme as permissões do perfil</li>
          <li>Consultar cofre, documentos e notificações separados por empresa</li>
          <li>Usar o <strong>Agente de IA pelo WhatsApp</strong> para abrir e consultar chamados</li>
          <li>Acessar outros módulos disponibilizados conforme o contrato e as autorizações</li>
        </ul>
      `
      : `
        <ul style="margin:0 0 20px 0;padding-left:20px;color:#475569;font-size:15px;line-height:1.8;">
          <li>Abrir e acompanhar <strong>seus próprios chamados</strong>, com mensagens e anexos</li>
          <li>Receber notificações pessoais sobre o andamento do atendimento</li>
          <li>Usar o <strong>Agente de IA pelo WhatsApp</strong> para abrir e consultar chamados</li>
          <li>Consultar Meu Cofre, documentos e ativos vinculados quando autorizados</li>
          <li>Usar acessibilidade, ajuda interativa e a experiência mobile</li>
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
            <h1 style="margin:0 0 8px 0;color:#ffffff;font-size:22px;font-weight:700;">Bem-vindo ao SENTIX AI</h1>
            <p style="margin:0;color:#94a3b8;font-size:13px;letter-spacing:1px;">TEC.IN MSP · Plataforma de Gestão de TI</p>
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
                ? 'Como gestor, você acompanhará as empresas autorizadas, seus chamados e os módulos liberados para sua função.'
                : 'Como colaborador, você poderá acompanhar seus próprios chamados e os recursos autorizados para sua conta.'}
            </p>

            <p style="margin:0 0 16px 0;color:#475569;font-size:15px;line-height:1.7;">
              O <strong style="color:#1e3a50;">SENTIX AI</strong>${companyName ? ` está disponível para a empresa <strong style="color:#1e3a50;">${safeCompany}</strong>` : ' está disponível para você'}.
              A plataforma reúne suporte, ativos, segurança, cofre, patrimônio, sustentabilidade e outros recursos operacionais em um ambiente organizado por empresa e perfil.
            </p>

            <p style="margin:0 0 12px 0;color:#1e3a50;font-size:15px;font-weight:600;">O que você terá acesso:</p>
            ${features}

            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:14px 18px;margin:0 0 24px 0;">
              <p style="margin:0;color:#64748b;font-size:13px;line-height:1.6;">
                Os menus exibidos dependem do perfil, da empresa vinculada e das permissões configuradas. O guia explica os recursos padrão e também os opcionais.
              </p>
            </div>

            <div style="background:#fff7ed;border-left:4px solid #e64729;border-radius:6px;padding:16px 20px;margin:0 0 24px 0;">
              <p style="margin:0;color:#1e3a50;font-size:14px;line-height:1.6;">
                <strong style="color:#e64729;">Atenção:</strong> Em breve você receberá um <strong>e-mail de convite</strong>
                com o link para criar sua conta. Ao receber, clique no link e <strong>defina sua senha</strong>
                para acessar o painel.
              </p>
            </div>

            <p style="margin:0 0 8px 0;color:#1e3a50;font-size:15px;font-weight:600;">Como acessar após o convite:</p>
            <ol style="margin:0 0 24px 0;padding-left:20px;color:#475569;font-size:15px;line-height:1.8;">
              <li>Crie sua senha em: <a href="${registerUrl}" style="color:#e64729;font-weight:600;">${registerUrl}</a> — utilize o e-mail que recebeu este convite</li>
              <li>Confirme o código de verificação enviado por e-mail</li>
              <li>Acesse o painel pelo endereço: <a href="${loginUrl}" style="color:#e64729;font-weight:600;">${loginUrl}</a></li>
            </ol>

            <!-- CTA Guides -->
            <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px 0;">
              <tr>
                <td style="background:#1e3a50;border-radius:8px;padding:20px;text-align:center;">
                  <p style="margin:0 0 16px 0;color:#ffffff;font-size:14px;">Consulte o guia completo da plataforma:</p>
                  <a href="${guideUrl}" style="display:inline-block;background:#e64729;color:#ffffff;text-decoration:none;padding:12px 32px;border-radius:6px;font-size:14px;font-weight:600;">
                    ${guideLabel}
                  </a>
                  ${isGestor ? `
                  <p style="margin:12px 0 10px 0;color:#94a3b8;font-size:12px;">O guia do gestor explica escopo de empresa, chamados, patrimônio, TI Verde e módulos opcionais.</p>
                  <a href="${productionDomain}/guia-usuario" style="color:#ffffff;font-size:12px;">Consultar também o Guia do Usuário</a>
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
            <p style="margin:0 0 4px 0;color:#94a3b8;font-size:12px;">TEC.IN MSP · Gestão e Suporte de TI</p>
            <p style="margin:0;color:#94a3b8;font-size:12px;">Sentix AI — Plataforma Inteligente de Gestão de TI</p>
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