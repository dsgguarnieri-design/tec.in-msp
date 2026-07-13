import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const redirectUri = `${url.origin}/api/functions/onedriveOAuth`;
    const clientId = Deno.env.get('ONEDRIVE_CLIENT_ID');
    const clientSecret = Deno.env.get('ONEDRIVE_CLIENT_SECRET');
    const base44 = createClientFromRequest(req);

    // OAuth callback from Microsoft (GET with code parameter) — public, no auth
    if (url.searchParams.has('code')) {
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state'); // storage_id

      const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          scope: 'Files.ReadWrite.All offline_access User.Read',
        }),
      });
      const tokens = await tokenResponse.json();

      if (tokens.error) {
        const errMsg = tokens.error_description || tokens.error;
        const html = `<html><body style="font-family:sans-serif;text-align:center;padding:40px"><h2>❌ Erro</h2><p>${errMsg}</p><script>window.opener&&window.opener.postMessage({type:'onedrive_oauth_error',error:${JSON.stringify(errMsg)}},'*');setTimeout(function(){window.close()},5000);</script></body></html>`;
        return new Response(html, { headers: { 'Content-Type': 'text/html' } });
      }

      // Update StorageConnection with tokens
      await base44.asServiceRole.entities.StorageConnection.update(state, {
        cloud_access_token: tokens.access_token,
        cloud_refresh_token: tokens.refresh_token,
        status: 'connected',
        last_test_status: 'success',
        last_test_at: new Date().toISOString(),
        last_error: '',
      }).catch(() => {});

      const html = `<html><body style="font-family:sans-serif;text-align:center;padding:40px"><h2>✓ Conta Microsoft conectada!</h2><p>Você pode fechar esta janela.</p><script>window.opener&&window.opener.postMessage({type:'onedrive_oauth_success'},'*');setTimeout(function(){window.close()},2000);</script></body></html>`;
      return new Response(html, { headers: { 'Content-Type': 'text/html' } });
    }

    // All other actions require POST with JSON body
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const body = await req.json().catch(() => ({}));

    // Refresh token — can be called from other backend functions (service role)
    if (body.action === 'refreshToken' && body.storage_id) {
      const storage = await base44.asServiceRole.entities.StorageConnection
        .get(body.storage_id).catch(() => null);
      if (!storage || !storage.cloud_refresh_token) {
        return Response.json({ success: false, error: 'No refresh token available' }, { status: 200 });
      }

      const refreshResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: storage.cloud_refresh_token,
          grant_type: 'refresh_token',
          scope: 'Files.ReadWrite.All offline_access User.Read',
        }),
      });
      const tokens = await refreshResponse.json();

      if (tokens.error) {
        return Response.json({
          success: false,
          error: tokens.error_description || tokens.error,
        }, { status: 200 });
      }

      await base44.asServiceRole.entities.StorageConnection.update(body.storage_id, {
        cloud_access_token: tokens.access_token,
        cloud_refresh_token: tokens.refresh_token || storage.cloud_refresh_token,
      });

      return Response.json({ success: true, access_token: tokens.access_token }, { status: 200 });
    }

    // Get auth URL — requires user auth
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    if (body.action === 'getAuthUrl' && body.storage_id) {
      const scope = encodeURIComponent('Files.ReadWrite.All offline_access User.Read');
      const authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=${clientId}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&response_mode=query&scope=${scope}&state=${body.storage_id}`;
      return Response.json({ authUrl, redirectUri }, { status: 200 });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});