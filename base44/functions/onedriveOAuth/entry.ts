import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const clientId = Deno.env.get('ONEDRIVE_CLIENT_ID');
    const clientSecret = Deno.env.get('ONEDRIVE_CLIENT_SECRET');
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    // Exchange authorization code for tokens (called from frontend OAuthCallback page)
    if (body.action === 'exchangeCode' && body.code && body.state) {
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

      const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code: body.code,
          redirect_uri: body.redirect_uri,
          grant_type: 'authorization_code',
          scope: 'Files.ReadWrite.All offline_access User.Read',
        }),
      });
      const tokens = await tokenResponse.json();

      if (tokens.error) {
        return Response.json({
          success: false,
          error: tokens.error_description || tokens.error,
        }, { status: 200 });
      }

      let accountEmail = "";
      let accountName = "";
      try {
        const meResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        if (meResponse.ok) {
          const me = await meResponse.json();
          accountEmail = me.mail || me.userPrincipalName || "";
          accountName = me.displayName || "";
        }
      } catch (e) {}

      await base44.asServiceRole.entities.StorageConnection.update(body.state, {
        cloud_access_token: tokens.access_token,
        cloud_refresh_token: tokens.refresh_token,
        cloud_account_email: accountEmail,
        cloud_account_name: accountName,
        status: 'connected',
        last_test_status: 'success',
        last_test_at: new Date().toISOString(),
        last_error: '',
      }).catch(() => {});

      return Response.json({ success: true, account_email: accountEmail, account_name: accountName }, { status: 200 });
    }

    // Refresh token — requires authenticated admin (service-role storage access is privileged)
    if (body.action === 'refreshToken' && body.storage_id) {
      const refreshUser = await base44.auth.me().catch(() => null);
      if (!refreshUser || refreshUser.role !== 'admin') {
        return Response.json({ success: false, error: 'Unauthorized' }, { status: 401 });
      }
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
      const redirectUri = body.redirect_uri;
      const scope = encodeURIComponent('Files.ReadWrite.All offline_access User.Read');
      const authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=${clientId}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&response_mode=query&scope=${scope}&state=${body.storage_id}`;
      return Response.json({ authUrl, redirectUri }, { status: 200 });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});