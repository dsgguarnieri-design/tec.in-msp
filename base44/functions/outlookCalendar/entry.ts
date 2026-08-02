import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const GRAPH_URL = 'https://graph.microsoft.com/v1.0';
const SCOPES = 'openid offline_access User.Read Calendars.ReadWrite';
const OUTLOOK_TIMEZONE = 'E. South America Standard Time';

function jsonError(message, status = 400) {
  return Response.json({ success: false, error: message }, { status });
}

async function getConnection(base44, email) {
  const rows = await base44.asServiceRole.entities.CalendarConnection.filter({ provider: 'outlook', connected_by: email });
  return rows?.[0] || null;
}

async function getCredential(base44, connection) {
  if (!connection?.id) return null;
  const rows = await base44.asServiceRole.entities.CalendarCredential.filter({ connection_id: connection.id });
  if (rows?.[0]) return rows[0];
  if (!connection.access_token && !connection.refresh_token) return null;
  const credential = await base44.asServiceRole.entities.CalendarCredential.create({
    provider: 'outlook', connection_id: connection.id, connected_by: connection.connected_by,
    access_token: connection.access_token || '', refresh_token: connection.refresh_token || '', expires_at: connection.expires_at || '',
  });
  await base44.asServiceRole.entities.CalendarConnection.update(connection.id, { access_token: '', refresh_token: '' });
  return credential;
}

async function saveCredential(base44, connection, values) {
  const current = await getCredential(base44, connection);
  if (current) return base44.asServiceRole.entities.CalendarCredential.update(current.id, values);
  return base44.asServiceRole.entities.CalendarCredential.create({ provider: 'outlook', connection_id: connection.id, connected_by: connection.connected_by, ...values });
}

async function refreshAccessToken(base44, connection, credential, clientId, clientSecret) {
  if (!credential?.refresh_token) throw new Error('Reconecte sua conta Microsoft para continuar.');
  const response = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: credential.refresh_token, grant_type: 'refresh_token', scope: SCOPES }),
  });
  const tokens = await response.json();
  if (!response.ok || tokens.error) throw new Error(tokens.error_description || tokens.error || 'Falha ao renovar a conexao Microsoft.');
  const expiresAt = new Date(Date.now() + Math.max(60, Number(tokens.expires_in || 3600) - 120) * 1000).toISOString();
  const updatedCredential = await saveCredential(base44, connection, {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token || credential.refresh_token,
    expires_at: expiresAt,
  });
  await base44.asServiceRole.entities.CalendarConnection.update(connection.id, {
    expires_at: expiresAt,
    status: 'connected',
    last_error: '',
  });
  return updatedCredential;
}

async function getActiveConnection(base44, email, clientId, clientSecret) {
  const connection = await getConnection(base44, email);
  if (!connection || connection.status !== 'connected') throw new Error('Conecte uma conta Microsoft 365 antes de acessar a agenda.');
  let credential = await getCredential(base44, connection);
  if (!credential) throw new Error('Reconecte sua conta Microsoft para proteger as credenciais da agenda.');
  const expiresSoon = !credential.expires_at || new Date(credential.expires_at).getTime() <= Date.now() + 120000;
  if (expiresSoon) credential = await refreshAccessToken(base44, connection, credential, clientId, clientSecret);
  return { connection, credential };
}

async function graphRequest(credential, path, options = {}) {
  const response = await fetch(`${GRAPH_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${credential.access_token}`,
      'Content-Type': 'application/json',
      Prefer: `outlook.timezone="${OUTLOOK_TIMEZONE}"`,
      ...(options.headers || {}),
    },
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `Microsoft Graph retornou erro ${response.status}.`);
  return data;
}

function normalizeEvent(event) {
  return {
    id: event.id,
    subject: event.subject || 'Sem titulo',
    body_preview: event.bodyPreview || '',
    body: event.body?.content || '',
    start: event.start?.dateTime || '',
    end: event.end?.dateTime || '',
    time_zone: event.start?.timeZone || OUTLOOK_TIMEZONE,
    is_all_day: Boolean(event.isAllDay),
    location: event.location?.displayName || '',
    web_link: event.webLink || '',
    organizer: event.organizer?.emailAddress || null,
    attendees: (event.attendees || []).map(item => item.emailAddress).filter(Boolean),
    is_online_meeting: Boolean(event.isOnlineMeeting),
  };
}

function buildEventPayload(event) {
  if (!event?.subject?.trim()) throw new Error('O titulo do compromisso e obrigatorio.');
  if (!event.start || !event.end) throw new Error('Informe o inicio e o termino do compromisso.');
  if (new Date(event.end).getTime() <= new Date(event.start).getTime()) throw new Error('O termino precisa ser posterior ao inicio.');
  return {
    subject: event.subject.trim(),
    body: { contentType: 'text', content: event.body || '' },
    start: { dateTime: event.start, timeZone: OUTLOOK_TIMEZONE },
    end: { dateTime: event.end, timeZone: OUTLOOK_TIMEZONE },
    location: { displayName: event.location || '' },
    isReminderOn: true,
    reminderMinutesBeforeStart: Number(event.reminder_minutes ?? 15),
  };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return jsonError('Method not allowed', 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return jsonError('Nao autorizado', 401);
    if (user.role !== 'admin') return jsonError('Agenda restrita aos administradores', 403);

    const clientId = Deno.env.get('OUTLOOK_CALENDAR_CLIENT_ID') || Deno.env.get('ONEDRIVE_CLIENT_ID');
    const clientSecret = Deno.env.get('OUTLOOK_CALENDAR_CLIENT_SECRET') || Deno.env.get('ONEDRIVE_CLIENT_SECRET');
    if (!clientId || !clientSecret) return jsonError('Configure OUTLOOK_CALENDAR_CLIENT_ID e OUTLOOK_CALENDAR_CLIENT_SECRET no Base44.', 500);

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === 'status') {
      const connection = await getConnection(base44, user.email);
      return Response.json({ success: true, connected: connection?.status === 'connected', account_email: connection?.account_email || '', account_name: connection?.account_name || '', last_sync_at: connection?.last_sync_at || null, last_error: connection?.last_error || '' });
    }

    if (action === 'getAuthUrl') {
      if (!body.redirect_uri) return jsonError('redirect_uri e obrigatorio.');
      const state = `outlook-calendar:${crypto.randomUUID()}`;
      const current = await getConnection(base44, user.email);
      const data = { provider: 'outlook', connected_by: user.email, oauth_state: state, status: 'connecting', last_error: '' };
      if (current) await base44.asServiceRole.entities.CalendarConnection.update(current.id, data);
      else await base44.asServiceRole.entities.CalendarConnection.create(data);
      const params = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: body.redirect_uri, response_mode: 'query', scope: SCOPES, state, prompt: 'select_account' });
      return Response.json({ success: true, auth_url: `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params}` });
    }

    if (action === 'exchangeCode') {
      if (!body.code || !body.state || !body.redirect_uri) return jsonError('Dados de autorizacao incompletos.');
      const connection = await getConnection(base44, user.email);
      if (!connection || connection.oauth_state !== body.state) return jsonError('Estado OAuth invalido ou expirado.', 403);
      const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code: body.code, redirect_uri: body.redirect_uri, grant_type: 'authorization_code', scope: SCOPES }),
      });
      const tokens = await tokenResponse.json();
      if (!tokenResponse.ok || tokens.error) {
        const error = tokens.error_description || tokens.error || 'Falha na autorizacao Microsoft.';
        await base44.asServiceRole.entities.CalendarConnection.update(connection.id, { status: 'error', last_error: error });
        return jsonError(error, 502);
      }
      const profileResponse = await fetch(`${GRAPH_URL}/me?$select=displayName,mail,userPrincipalName`, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
      const profile = await profileResponse.json().catch(() => ({}));
      const expiresAt = new Date(Date.now() + Math.max(60, Number(tokens.expires_in || 3600) - 120) * 1000).toISOString();
      await saveCredential(base44, connection, {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token || '',
        expires_at: expiresAt,
      });
      await base44.asServiceRole.entities.CalendarConnection.update(connection.id, {
        account_email: profile.mail || profile.userPrincipalName || '',
        account_name: profile.displayName || '',
        access_token: '',
        refresh_token: '',
        expires_at: expiresAt,
        oauth_state: '',
        status: 'connected',
        last_sync_at: new Date().toISOString(),
        last_error: '',
      });
      return Response.json({ success: true, account_email: profile.mail || profile.userPrincipalName || '', account_name: profile.displayName || '' });
    }

    if (action === 'disconnect') {
      const connection = await getConnection(base44, user.email);
      if (connection) {
        const credential = await getCredential(base44, connection);
        if (credential) await base44.asServiceRole.entities.CalendarCredential.delete(credential.id);
        await base44.asServiceRole.entities.CalendarConnection.delete(connection.id);
      }
      return Response.json({ success: true });
    }

    const { connection, credential } = await getActiveConnection(base44, user.email, clientId, clientSecret);

    if (action === 'listEvents') {
      if (!body.start || !body.end) return jsonError('Periodo da agenda e obrigatorio.');
      const params = new URLSearchParams({ startDateTime: body.start, endDateTime: body.end, '$orderby': 'start/dateTime', '$top': '250', '$select': 'id,subject,body,bodyPreview,start,end,isAllDay,location,webLink,organizer,attendees,isOnlineMeeting' });
      const result = await graphRequest(credential, `/me/calendarView?${params}`);
      await base44.asServiceRole.entities.CalendarConnection.update(connection.id, { last_sync_at: new Date().toISOString(), last_error: '' });
      return Response.json({ success: true, events: (result.value || []).map(normalizeEvent) });
    }

    if (action === 'createEvent') {
      const created = await graphRequest(credential, '/me/events', { method: 'POST', body: JSON.stringify(buildEventPayload(body.event)) });
      return Response.json({ success: true, event: normalizeEvent(created) });
    }

    if (action === 'updateEvent') {
      if (!body.event_id) return jsonError('event_id e obrigatorio.');
      const updated = await graphRequest(credential, `/me/events/${encodeURIComponent(body.event_id)}`, { method: 'PATCH', body: JSON.stringify(buildEventPayload(body.event)) });
      return Response.json({ success: true, event: normalizeEvent(updated) });
    }

    if (action === 'deleteEvent') {
      if (!body.event_id) return jsonError('event_id e obrigatorio.');
      await graphRequest(credential, `/me/events/${encodeURIComponent(body.event_id)}`, { method: 'DELETE' });
      return Response.json({ success: true });
    }

    return jsonError('Acao invalida.');
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
});
