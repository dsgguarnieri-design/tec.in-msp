import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { cachedAgendaRead, isAgendaRateLimit } from '../../shared/agendaReads.ts';

const GRAPH_URL = 'https://graph.microsoft.com/v1.0';
const GOOGLE_CALENDAR_URL = 'https://www.googleapis.com/calendar/v3';
const OUTLOOK_SCOPES = 'openid offline_access User.Read Calendars.ReadWrite';
const GOOGLE_SCOPES = 'openid email profile https://www.googleapis.com/auth/calendar';
const OUTLOOK_TIMEZONE = 'E. South America Standard Time';
const GOOGLE_TIMEZONE = 'America/Sao_Paulo';
const COLORS = ['#2563eb', '#16a34a', '#7c3aed', '#ea580c', '#0891b2', '#db2777', '#4f46e5', '#65a30d'];

function error(message: string, _status = 400) {
  return Response.json({ success: false, error: message }, { status: 200 });
}

// Cache em memória de eventos por janela (reduz chamadas externas)
const eventCache = new Map<string, { events: any[]; errors: any[]; expiresAt: number }>();
const EVENT_CACHE_TTL_MS = 5 * 60 * 1000;

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function providerConfig(provider: string) {
  if (provider === 'outlook') {
    return {
      clientId: Deno.env.get('OUTLOOK_CALENDAR_CLIENT_ID') || Deno.env.get('ONEDRIVE_CLIENT_ID') || '',
      clientSecret: Deno.env.get('OUTLOOK_CALENDAR_CLIENT_SECRET') || Deno.env.get('ONEDRIVE_CLIENT_SECRET') || '',
      scopes: OUTLOOK_SCOPES,
    };
  }
  if (provider === 'google') {
    return {
      clientId: Deno.env.get('GOOGLE_CALENDAR_CLIENT_ID') || '',
      clientSecret: Deno.env.get('GOOGLE_CALENDAR_CLIENT_SECRET') || '',
      scopes: GOOGLE_SCOPES,
    };
  }
  throw new Error('Provedor de calendario invalido.');
}

async function connectionsFor(base44: any, email: string) {
  const rows = await base44.asServiceRole.entities.CalendarConnection.filter({ connected_by: email });
  return (rows || []).sort((a: any, b: any) => new Date(a.created_date || 0).getTime() - new Date(b.created_date || 0).getTime());
}

async function ownedConnection(base44: any, email: string, connectionId: string) {
  if (!connectionId) throw new Error('Selecione uma agenda conectada.');
  const connection = await base44.asServiceRole.entities.CalendarConnection.get(connectionId).catch(() => null);
  if (!connection || connection.connected_by !== email) throw new Error('Agenda conectada nao encontrada.');
  return connection;
}

async function getCredential(base44: any, connection: any) {
  if (connection._credential) return connection._credential;
  const rows = await cachedAgendaRead('calendar-credential:' + connection.id, () => base44.asServiceRole.entities.CalendarCredential.filter({ connection_id: connection.id }));
  if (rows?.[0]) return rows[0];
  if (!connection.access_token && !connection.refresh_token) return null;
  const credential = await base44.asServiceRole.entities.CalendarCredential.create({
    provider: connection.provider,
    connection_id: connection.id,
    connected_by: connection.connected_by,
    access_token: connection.access_token || '',
    refresh_token: connection.refresh_token || '',
    expires_at: connection.expires_at || '',
  });
  await base44.asServiceRole.entities.CalendarConnection.update(connection.id, { access_token: '', refresh_token: '' });
  return credential;
}

async function saveCredential(base44: any, connection: any, values: Record<string, unknown>) {
  const current = await getCredential(base44, connection);
  if (current) return base44.asServiceRole.entities.CalendarCredential.update(current.id, values);
  return base44.asServiceRole.entities.CalendarCredential.create({
    provider: connection.provider,
    connection_id: connection.id,
    connected_by: connection.connected_by,
    ...values,
  });
}

async function refreshCredential(base44: any, connection: any, credential: any) {
  if (!credential?.refresh_token) throw new Error(`Reconecte a conta ${connection.account_email || connection.provider}.`);
  const config = providerConfig(connection.provider);
  if (!config.clientId || !config.clientSecret) throw new Error(`Credenciais ${connection.provider === 'google' ? 'Google' : 'Microsoft'} nao configuradas.`);
  const tokenUrl = connection.provider === 'google'
    ? 'https://oauth2.googleapis.com/token'
    : 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
  const params: Record<string, string> = {
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: credential.refresh_token,
    grant_type: 'refresh_token',
  };
  if (connection.provider === 'outlook') params.scope = config.scopes;
  const response = await fetchWithTimeout(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok || tokens.error) throw new Error(tokens.error_description || tokens.error || 'Falha ao renovar a conexao da agenda.');
  const expiresAt = new Date(Date.now() + Math.max(60, Number(tokens.expires_in || 3600) - 120) * 1000).toISOString();
  const updated = await base44.asServiceRole.entities.CalendarCredential.update(credential.id, {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token || credential.refresh_token,
    expires_at: expiresAt,
  });
  connection._credential = updated;
  connection.expires_at = expiresAt;
  return updated;
}

async function activeCredential(base44: any, connection: any) {
  if (connection.status !== 'connected' || connection.is_enabled === false) throw new Error('Esta agenda nao esta ativa.');
  let credential = await getCredential(base44, connection);
  if (!credential) throw new Error('Reconecte esta agenda para proteger as credenciais.');
  if (!credential.expires_at || new Date(credential.expires_at).getTime() <= Date.now() + 120000) {
    credential = await refreshCredential(base44, connection, credential);
  }
  return credential;
}

async function apiRequest(connection: any, credential: any, path: string, options: RequestInit = {}) {
  const baseUrl = connection.provider === 'google' ? GOOGLE_CALENDAR_URL : GRAPH_URL;
  const response = await fetchWithTimeout(`${baseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${credential.access_token}`,
      'Content-Type': 'application/json',
      ...(connection.provider === 'outlook' ? { Prefer: `outlook.timezone="${OUTLOOK_TIMEZONE}"` } : {}),
      ...(options.headers || {}),
    },
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || data.error_description || `O provedor retornou erro ${response.status}.`);
  return data;
}

function eventDate(value: any) {
  return value?.dateTime || (value?.date ? `${value.date}T00:00:00` : '');
}

function normalizeEvent(connection: any, event: any) {
  const outlook = connection.provider === 'outlook';
  const rawId = event.id;
  return {
    id: `${connection.id}:${rawId}`,
    raw_event_id: rawId,
    connection_id: connection.id,
    provider: connection.provider,
    source_name: connection.connection_label || connection.account_name || connection.account_email || (outlook ? 'Outlook' : 'Google Agenda'),
    source_color: connection.color || (outlook ? '#2563eb' : '#16a34a'),
    subject: event.subject || event.summary || 'Sem titulo',
    body_preview: event.bodyPreview || event.description || '',
    body: event.body?.content || event.description || '',
    start: outlook ? event.start?.dateTime || '' : eventDate(event.start),
    end: outlook ? event.end?.dateTime || '' : eventDate(event.end),
    is_all_day: outlook ? Boolean(event.isAllDay) : Boolean(event.start?.date),
    location: outlook ? event.location?.displayName || '' : event.location || '',
    web_link: outlook ? event.webLink || '' : event.htmlLink || '',
  };
}

function validateEvent(event: any) {
  if (!event?.subject?.trim()) throw new Error('O titulo do compromisso e obrigatorio.');
  if (!event.start || !event.end) throw new Error('Informe o inicio e o termino do compromisso.');
  if (new Date(event.end).getTime() <= new Date(event.start).getTime()) throw new Error('O termino precisa ser posterior ao inicio.');
}

function eventPayload(provider: string, event: any) {
  validateEvent(event);
  if (provider === 'google') {
    return {
      summary: event.subject.trim(),
      description: event.body || '',
      start: { dateTime: event.start, timeZone: GOOGLE_TIMEZONE },
      end: { dateTime: event.end, timeZone: GOOGLE_TIMEZONE },
      location: event.location || '',
      reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: Number(event.reminder_minutes ?? 15) }] },
    };
  }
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

function safeConnection(connection: any) {
  return {
    id: connection.id,
    provider: connection.provider,
    account_email: connection.account_email || '',
    account_name: connection.account_name || '',
    connection_label: connection.connection_label || '',
    color: connection.color || (connection.provider === 'google' ? '#16a34a' : '#2563eb'),
    is_enabled: connection.is_enabled !== false,
    status: connection.status || 'connecting',
    last_sync_at: connection.last_sync_at || null,
    last_error: connection.last_error || '',
  };
}

export default async function(req) {
  try {
    if (req.method !== 'POST') return error('Method not allowed', 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return error('Nao autorizado', 401);
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === 'listConnections') {
      const rows = await connectionsFor(base44, user.email);
      return Response.json({ success: true, connections: rows.map(safeConnection) });
    }

    if (action === 'getAuthUrl') {
      const provider = body.provider;
      const config = providerConfig(provider);
      if (!config.clientId || !config.clientSecret) {
        const prefix = provider === 'google' ? 'GOOGLE_CALENDAR' : 'OUTLOOK_CALENDAR';
        return error(`Configure ${prefix}_CLIENT_ID e ${prefix}_CLIENT_SECRET no Base44.`, 500);
      }
      if (!body.redirect_uri) return error('redirect_uri e obrigatorio.');
      const state = `calendar:${provider}:${crypto.randomUUID()}`;
      const current = await connectionsFor(base44, user.email);
      const pending = current.find((item: any) => item.provider === provider && item.status === 'connecting');
      const connection = pending
        ? await base44.asServiceRole.entities.CalendarConnection.update(pending.id, { oauth_state: state, last_error: '' })
        : await base44.asServiceRole.entities.CalendarConnection.create({
            provider,
            connected_by: user.email,
            connection_label: provider === 'google' ? 'Google Agenda' : 'Outlook',
            color: COLORS[current.length % COLORS.length],
            is_enabled: true,
            oauth_state: state,
            status: 'connecting',
            last_error: '',
          });
      let authUrl = '';
      if (provider === 'google') {
        const params = new URLSearchParams({
          client_id: config.clientId,
          redirect_uri: body.redirect_uri,
          response_type: 'code',
          scope: config.scopes,
          state,
          access_type: 'offline',
          prompt: 'consent select_account',
          include_granted_scopes: 'true',
        });
        authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
      } else {
        const params = new URLSearchParams({ client_id: config.clientId, response_type: 'code', redirect_uri: body.redirect_uri, response_mode: 'query', scope: config.scopes, state, prompt: 'select_account' });
        authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params}`;
      }
      return Response.json({ success: true, connection_id: connection.id, auth_url: authUrl });
    }

    if (action === 'exchangeCode') {
      if (!body.code || !body.state || !body.redirect_uri) return error('Dados de autorizacao incompletos.');
      const rows = await connectionsFor(base44, user.email);
      const connection = rows.find((item: any) => item.oauth_state === body.state);
      if (!connection) return error('Estado OAuth invalido ou expirado.', 403);
      const config = providerConfig(connection.provider);
      const tokenUrl = connection.provider === 'google' ? 'https://oauth2.googleapis.com/token' : 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
      const params: Record<string, string> = {
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code: body.code,
        redirect_uri: body.redirect_uri,
        grant_type: 'authorization_code',
      };
      if (connection.provider === 'outlook') params.scope = config.scopes;
      const tokenResponse = await fetch(tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
      const tokens = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok || tokens.error) {
        const message = tokens.error_description || tokens.error || 'Falha na autorizacao da agenda.';
        await base44.asServiceRole.entities.CalendarConnection.update(connection.id, { status: 'error', last_error: message });
        return error(message, 502);
      }
      let profile: any = {};
      if (connection.provider === 'google') {
        const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tokens.access_token}` } });
        profile = await profileResponse.json().catch(() => ({}));
      } else {
        const profileResponse = await fetch(`${GRAPH_URL}/me?$select=displayName,mail,userPrincipalName`, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
        profile = await profileResponse.json().catch(() => ({}));
      }
      const email = profile.email || profile.mail || profile.userPrincipalName || '';
      const name = profile.name || profile.displayName || email;
      const expiresAt = new Date(Date.now() + Math.max(60, Number(tokens.expires_in || 3600) - 120) * 1000).toISOString();
      await saveCredential(base44, connection, { access_token: tokens.access_token, refresh_token: tokens.refresh_token || '', expires_at: expiresAt });
      await base44.asServiceRole.entities.CalendarConnection.update(connection.id, {
        account_email: email,
        account_name: name,
        connection_label: name || email || (connection.provider === 'google' ? 'Google Agenda' : 'Outlook'),
        access_token: '', refresh_token: '', expires_at: expiresAt, oauth_state: '', status: 'connected',
        last_sync_at: new Date().toISOString(), last_error: '', is_enabled: true,
      });
      return Response.json({ success: true, connection: safeConnection({ ...connection, account_email: email, account_name: name, connection_label: name || email, expires_at: expiresAt, status: 'connected' }) });
    }

    if (action === 'disconnect') {
      const connection = await ownedConnection(base44, user.email, body.connection_id);
      const credential = await getCredential(base44, connection);
      if (credential) await base44.asServiceRole.entities.CalendarCredential.delete(credential.id);
      await base44.asServiceRole.entities.CalendarConnection.delete(connection.id);
      return Response.json({ success: true });
    }

    if (action === 'updateConnection') {
      const connection = await ownedConnection(base44, user.email, body.connection_id);
      const updates: Record<string, unknown> = {};
      if (body.connection_label !== undefined) updates.connection_label = String(body.connection_label || '').trim().slice(0, 100);
      if (body.color !== undefined && /^#[0-9a-f]{6}$/i.test(body.color)) updates.color = body.color;
      if (body.is_enabled !== undefined) updates.is_enabled = Boolean(body.is_enabled);
      const updated = await base44.asServiceRole.entities.CalendarConnection.update(connection.id, updates);
      return Response.json({ success: true, connection: safeConnection(updated) });
    }

    if (action === 'listEvents') {
      if (!body.start || !body.end) return error('Periodo da agenda e obrigatorio.');
      const cacheKey = `${user.email}:${body.start}:${body.end}:${body.connection_id || 'all'}`;
      const cached = eventCache.get(cacheKey);
      if (!body.force && cached && cached.expiresAt > Date.now()) {
        return Response.json({ success: true, events: cached.events, errors: cached.errors, cached: true });
      }
      const allRows = await connectionsFor(base44, user.email);
      const rows = allRows.filter((item: any) => item.status === 'connected' && item.is_enabled !== false && (!body.connection_id || item.id === body.connection_id));
      const credentials = rows.length ? await cachedAgendaRead('calendar-credentials:' + user.email, () => base44.asServiceRole.entities.CalendarCredential.filter({ connection_id: { $in: rows.map((item: any) => item.id) } })) : [];
      const events: any[] = [];
      const errors: any[] = [];
      const updates: any[] = [];
      for (const connection of rows) {
        connection._credential = credentials.find((item: any) => item.connection_id === connection.id);
        try {
          const credential = await activeCredential(base44, connection);
          let result: any;
          if (connection.provider === 'google') {
            const params = new URLSearchParams({ timeMin: body.start, timeMax: body.end, singleEvents: 'true', orderBy: 'startTime', maxResults: '250' });
            result = await apiRequest(connection, credential, `/calendars/primary/events?${params}`);
            events.push(...(result.items || []).filter((item: any) => item.status !== 'cancelled').map((item: any) => normalizeEvent(connection, item)));
          } else {
            const params = new URLSearchParams({ startDateTime: body.start, endDateTime: body.end, '$orderby': 'start/dateTime', '$top': '250', '$select': 'id,subject,body,bodyPreview,start,end,isAllDay,location,webLink' });
            result = await apiRequest(connection, credential, `/me/calendarView?${params}`);
            events.push(...(result.value || []).map((item: any) => normalizeEvent(connection, item)));
          }
          const values = { last_sync_at: new Date().toISOString(), last_error: '', expires_at: connection.expires_at };
          Object.assign(connection, values);
          updates.push({ id: connection.id, ...values });
        } catch (cause) {
          const message = cause?.message || 'Falha ao sincronizar.';
          errors.push({ connection_id: connection.id, message });
          // A temporary database throttle must not be saved as a broken account.
          if (!isAgendaRateLimit(cause)) {
            connection.last_error = message;
            updates.push({ id: connection.id, last_error: message });
          }
        }
      }
      if (updates.length) {
        try { await base44.asServiceRole.entities.CalendarConnection.bulkUpdate(updates); }
        catch (cause) {
          if (!isAgendaRateLimit(cause)) throw cause;
          console.warn('Calendar sync metadata temporarily limited; fetched events preserved');
        }
      }
      const safeTime = (value: any) => {
        const time = value ? new Date(value).getTime() : NaN;
        return Number.isFinite(time) ? time : 0;
      };
      events.sort((a, b) => safeTime(a.start) - safeTime(b.start));
      if (eventCache.size > 50) eventCache.clear();
      if (!errors.length) eventCache.set(cacheKey, { events, errors, expiresAt: Date.now() + EVENT_CACHE_TTL_MS });
      else eventCache.delete(cacheKey);
      return Response.json({ success: true, events, errors, connections: allRows.map(safeConnection) });
    }

    if (['createEvent', 'updateEvent', 'deleteEvent'].includes(action)) {
      const connection = await ownedConnection(base44, user.email, body.connection_id);
      const credential = await activeCredential(base44, connection);
      const rawEventId = body.event_id;
      if (action === 'createEvent') {
        const path = connection.provider === 'google' ? '/calendars/primary/events' : '/me/events';
        const created = await apiRequest(connection, credential, path, { method: 'POST', body: JSON.stringify(eventPayload(connection.provider, body.event)) });
        return Response.json({ success: true, event: normalizeEvent(connection, created) });
      }
      if (!rawEventId) return error('event_id e obrigatorio.');
      const path = connection.provider === 'google'
        ? `/calendars/primary/events/${encodeURIComponent(rawEventId)}`
        : `/me/events/${encodeURIComponent(rawEventId)}`;
      if (action === 'deleteEvent') {
        await apiRequest(connection, credential, path, { method: 'DELETE' });
        return Response.json({ success: true });
      }
      const updated = await apiRequest(connection, credential, path, { method: 'PATCH', body: JSON.stringify(eventPayload(connection.provider, body.event)) });
      return Response.json({ success: true, event: normalizeEvent(connection, updated) });
    }

    return error('Acao invalida.');
  } catch (cause) {
    return Response.json({ success: false, error: cause?.message || 'Falha ao processar a central de agendas.' }, { status: 200 });
  }
}