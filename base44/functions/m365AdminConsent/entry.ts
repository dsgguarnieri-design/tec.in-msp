import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);

    // GET = callback do redirect apos consentimento do admin
    if (req.method === 'GET') {
      const adminConsent = url.searchParams.get('admin_consent');
      const tenant = url.searchParams.get('tenant');
      const error = url.searchParams.get('error');
      const errorDesc = url.searchParams.get('error_description');

      if (error) {
        const html = `<html><body style="font-family:sans-serif;text-align:center;padding:40px">
          <h2 style="color:#e64729">Consentimento negado</h2>
          <p>${escapeHtml(errorDesc || error)}</p>
          <p style="color:#666">Voce pode fechar esta aba.</p>
          <script>setTimeout(()=>window.close(),5000)</script>
        </body></html>`;
        return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }

      if (adminConsent === 'True' && tenant) {
        const html = `<html><body style="font-family:sans-serif;text-align:center;padding:40px">
          <h2 style="color:#16a34a">Consentimento concedido!</h2>
          <p>Tenant ID: <strong>${escapeHtml(tenant)}</strong></p>
          <p>O backup SaaS ja pode ser executado para este tenant.</p>
          <p style="color:#666">Voce pode fechar esta aba.</p>
          <script>setTimeout(()=>window.close(),5000)</script>
        </body></html>`;
        return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }

      return new Response('<html><body><p>Consentimento pendente.</p></body></html>', {
        status: 200, headers: { 'Content-Type': 'text/html' }
      });
    }

    // POST = gerar URL de consentimento
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) {
      return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
    }

    const { tenant_id } = await req.json();
    if (!tenant_id) {
      return Response.json({ success: false, error: 'tenant_id e obrigatorio' }, { status: 200 });
    }

    const clientId = Deno.env.get('M365_CLIENT_ID');
    if (!clientId) {
      return Response.json({
        success: false,
        error: 'M365_CLIENT_ID nao configurado. Registre o app Azure AD multi-tenant e configure os secrets.'
      }, { status: 200 });
    }

    const appBaseUrl = `https://base44.app/api/apps/${Deno.env.get('BASE44_APP_ID')}/functions/m365AdminConsent`;
    const redirectUri = Deno.env.get('M365_REDIRECT_URL') || appBaseUrl;

    const consentUrl = `https://login.microsoftonline.com/${tenant_id}/adminconsent` +
      `?client_id=${clientId}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&scope=https://graph.microsoft.com/.default`;

    return Response.json({ success: true, consent_url: consentUrl }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});