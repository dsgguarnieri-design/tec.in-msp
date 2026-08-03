import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const VALID_EVENT_STATUSES = new Set([
  'queued', 'downloading', 'verifying', 'staged', 'installing', 'validating',
  'succeeded', 'failed', 'rolling_back', 'rolled_back',
]);
const CHANNEL_ACCESS: Record<string, string[]> = {
  stable: ['stable'],
  pilot: ['stable', 'pilot'],
  internal: ['stable', 'pilot', 'internal'],
};

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status });
}

function clean(value: unknown, max = 500) {
  return String(value || '').trim().slice(0, max);
}

function normalizeHostname(value: unknown) {
  return clean(value, 255).toUpperCase();
}

function normalizeVersion(value: unknown) {
  return clean(value, 40).replace(/^v/i, '');
}

function compareVersions(leftValue: unknown, rightValue: unknown) {
  const parse = (value: unknown) => normalizeVersion(value).split('.').map((part) => Number.parseInt(part, 10) || 0);
  const left = parse(leftValue);
  const right = parse(rightValue);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    if ((left[index] || 0) > (right[index] || 0)) return 1;
    if ((left[index] || 0) < (right[index] || 0)) return -1;
  }
  return 0;
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function randomToken(bytes = 32) {
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = '';
  for (const byte of raw) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function rolloutBucket(deviceId: string) {
  const digest = await sha256Hex(deviceId);
  return Number.parseInt(digest.slice(0, 8), 16) % 100;
}

async function authenticateDevice(base44: any, req: Request) {
  const deviceId = clean(req.headers.get('x-sentix-device-id'), 120);
  const token = clean(req.headers.get('x-sentix-device-token'), 300);
  if (!deviceId || !token) return null;

  const devices = await base44.asServiceRole.entities.AgentDevice.filter({ device_id: deviceId });
  const device = devices?.[0];
  if (!device || device.enabled === false) return null;
  const tokenHash = await sha256Hex(token);
  if (tokenHash !== device.token_hash) return null;
  return device;
}

async function findAsset(base44: any, device: any) {
  if (device.asset_id) {
    const byId = await base44.asServiceRole.entities.Asset.get(device.asset_id).catch(() => null);
    if (byId) return byId;
  }
  const matches = await base44.asServiceRole.entities.Asset.filter({
    client_id: device.client_id,
    hostname: device.hostname,
  });
  return matches?.[0] || null;
}

async function handleEnrollment(base44: any, body: any, req: Request) {
  const enrollmentToken = clean(body.enrollment_token, 300);
  const hostname = normalizeHostname(body.hostname);
  const deviceId = clean(body.device_id, 120);
  if (!enrollmentToken || !hostname || !deviceId) {
    return json({ success: false, error: 'enrollment_token, hostname e device_id sao obrigatorios' }, 400);
  }

  const tokenHash = await sha256Hex(enrollmentToken);
  const tokens = await base44.asServiceRole.entities.AgentEnrollmentToken.filter({ token_hash: tokenHash });
  const enrollment = tokens?.[0];
  const nowMs = Date.now();
  if (!enrollment || enrollment.revoked === true || new Date(enrollment.expires_at || 0).getTime() <= nowMs) {
    return json({ success: false, error: 'Token de instalacao invalido ou expirado' }, 401);
  }
  if ((Number(enrollment.used_count) || 0) >= Math.max(1, Number(enrollment.max_uses) || 1)) {
    return json({ success: false, error: 'Token de instalacao ja utilizado' }, 401);
  }

  const client = await base44.asServiceRole.entities.Client.get(enrollment.client_id).catch(() => null);
  if (!client) return json({ success: false, error: 'Empresa do token nao encontrada' }, 404);

  const existingAssets = await base44.asServiceRole.entities.Asset.filter({ client_id: enrollment.client_id, hostname });
  let asset = existingAssets?.[0];
  if (!asset) {
    asset = await base44.asServiceRole.entities.Asset.create({
      client_id: enrollment.client_id,
      hostname,
      asset_type: 'Workstation',
      status: 'offline',
      registered_by_agent: true,
      agent_v5_enrolled: true,
      agent_update_channel: enrollment.channel || 'stable',
      shared_with: Array.isArray(client.shared_with) ? client.shared_with : [],
    });
  }

  const deviceToken = randomToken(32);
  const deviceTokenHash = await sha256Hex(deviceToken);
  const existingDevices = await base44.asServiceRole.entities.AgentDevice.filter({ device_id: deviceId });
  const deviceData = {
    device_id: deviceId,
    asset_id: asset.id,
    client_id: enrollment.client_id,
    hostname,
    token_hash: deviceTokenHash,
    channel: enrollment.channel || 'stable',
    enabled: true,
    updater_version: normalizeVersion(body.updater_version),
    agent_version: normalizeVersion(body.agent_version),
    enrolled_at: new Date().toISOString(),
    last_authenticated_at: new Date().toISOString(),
    last_ip: clean(req.headers.get('x-forwarded-for')?.split(',')[0], 80),
  };
  const device = existingDevices?.[0]
    ? await base44.asServiceRole.entities.AgentDevice.update(existingDevices[0].id, deviceData)
    : await base44.asServiceRole.entities.AgentDevice.create(deviceData);

  await base44.asServiceRole.entities.AgentEnrollmentToken.update(enrollment.id, {
    used_count: (Number(enrollment.used_count) || 0) + 1,
    last_used_at: new Date().toISOString(),
  });
  await base44.asServiceRole.entities.Asset.update(asset.id, {
    agent_v5_enrolled: true,
    agent_update_channel: device.channel,
    agent_updater_version: normalizeVersion(body.updater_version),
    agent_update_status: 'idle',
    agent_update_last_error: '',
    agent_update_error_code: '',
  });

  return json({
    success: true,
    device_id: device.device_id,
    device_token: deviceToken,
    asset_id: asset.id,
    client_id: enrollment.client_id,
    channel: device.channel,
    poll_interval_seconds: 900,
  });
}

async function selectRelease(base44: any, device: any, asset: any) {
  const desiredVersion = normalizeVersion(asset?.agent_update_desired_version);
  if (desiredVersion) {
    const exact = await base44.asServiceRole.entities.AgentRelease.filter({ version: desiredVersion, status: 'published' });
    return exact?.sort((a: any, b: any) => compareVersions(b.version, a.version))[0] || null;
  }

  const allowedChannels = CHANNEL_ACCESS[device.channel] || CHANNEL_ACCESS.stable;
  const published = await base44.asServiceRole.entities.AgentRelease.filter({ status: 'published' });
  const eligible = (published || [])
    .filter((release: any) => allowedChannels.includes(release.channel))
    .sort((a: any, b: any) => compareVersions(b.version, a.version));
  for (const release of eligible) {
    const percentage = Math.max(0, Math.min(100, Number(release.rollout_percentage) || 0));
    if (percentage === 100 || await rolloutBucket(device.device_id) < percentage) return release;
  }
  return null;
}

async function handleCheck(base44: any, device: any, body: any, req: Request) {
  const now = new Date().toISOString();
  const agentVersion = normalizeVersion(body.agent_version || device.agent_version);
  const updaterVersion = normalizeVersion(body.updater_version || device.updater_version);
  const asset = await findAsset(base44, device);
  if (!asset) return json({ success: false, error: 'Ativo vinculado nao encontrado' }, 404);

  await base44.asServiceRole.entities.AgentDevice.update(device.id, {
    agent_version: agentVersion,
    updater_version: updaterVersion,
    last_authenticated_at: now,
    last_ip: clean(req.headers.get('x-forwarded-for')?.split(',')[0], 80),
  });
  await base44.asServiceRole.entities.Asset.update(asset.id, {
    agent_v5_enrolled: true,
    agent_updater_version: updaterVersion,
    last_seen_at: now,
    status: 'online',
  });

  const release = await selectRelease(base44, device, asset);
  if (!release || compareVersions(agentVersion, release.version) >= 0) {
    return json({ success: true, update_available: false, poll_interval_seconds: 900 });
  }

  const nextRetryAt = new Date(asset.agent_update_next_retry_at || 0).getTime();
  if (asset.agent_update_status === 'failed' && Number.isFinite(nextRetryAt) && nextRetryAt > Date.now()) {
    return json({
      success: true,
      update_available: false,
      reason: 'retry_scheduled',
      next_retry_at: asset.agent_update_next_retry_at,
      poll_interval_seconds: Math.min(900, Math.max(60, Math.ceil((nextRetryAt - Date.now()) / 1000))),
    });
  }

  const targetChanged = normalizeVersion(asset.agent_update_target_version) !== normalizeVersion(release.version);
  await base44.asServiceRole.entities.Asset.update(asset.id, {
    agent_update_status: 'queued',
    agent_update_target_version: release.version,
    agent_update_previous_version: agentVersion,
    agent_update_progress: 0,
    agent_update_last_requested_at: now,
    agent_update_last_event_at: now,
    agent_update_last_error: '',
    agent_update_error_code: '',
    ...(targetChanged ? { agent_update_attempts: 0 } : {}),
  });

  return json({
    success: true,
    update_available: true,
    release: {
      version: release.version,
      channel: release.channel,
      artifact_url: release.artifact_url,
      sha256: release.sha256,
      file_size: release.file_size || 0,
      entry_point: release.entry_point || 'SentixAgent.exe',
      service_name: release.service_name || 'SentixAgent',
      health_timeout_seconds: Math.max(30, Number(release.health_timeout_seconds) || 120),
      publisher: release.publisher || 'TEC.IN MSP',
      publisher_thumbprint: clean(release.publisher_thumbprint, 120).replace(/\s/g, '').toUpperCase(),
      min_updater_version: release.min_updater_version || '1.0.0',
      mandatory: release.mandatory === true,
      release_notes: clean(release.release_notes, 4000),
    },
    poll_interval_seconds: 900,
  });
}

async function updateReleaseCounters(base44: any, body: any, status: string, now: string) {
  if (!['succeeded', 'failed', 'rolled_back'].includes(status)) return;
  const version = normalizeVersion(body.target_version);
  if (!version) return;
  const releases = await base44.asServiceRole.entities.AgentRelease.filter({ version });
  const release = releases?.find((item: any) => item.status !== 'retired');
  if (!release) return;

  const next = {
    success_count: Number(release.success_count) || 0,
    failure_count: Number(release.failure_count) || 0,
    rollback_count: Number(release.rollback_count) || 0,
  };
  if (status === 'succeeded') next.success_count += 1;
  if (status === 'failed') next.failure_count += 1;
  if (status === 'rolled_back') {
    next.failure_count += 1;
    next.rollback_count += 1;
  }
  const outcomes = next.success_count + next.failure_count;
  const failureRate = outcomes > 0 ? (next.failure_count / outcomes) * 100 : 0;
  const threshold = Math.max(0.1, Number(release.failure_threshold_percentage) || 2);
  const shouldPause = outcomes >= 5 && failureRate >= threshold && release.status === 'published';
  await base44.asServiceRole.entities.AgentRelease.update(release.id, {
    ...next,
    ...(status !== 'succeeded' ? { last_failure_at: now } : {}),
    ...(shouldPause ? { status: 'paused', paused_at: now } : {}),
  });
}

async function handleReport(base44: any, device: any, body: any) {
  const status = clean(body.status, 40);
  const eventId = clean(body.event_id, 120);
  if (!eventId || !VALID_EVENT_STATUSES.has(status)) {
    return json({ success: false, error: 'event_id ou status invalido' }, 400);
  }

  const duplicates = await base44.asServiceRole.entities.AgentUpdateEvent.filter({ event_id: eventId });
  if (duplicates?.length) return json({ success: true, duplicate: true });

  const asset = await findAsset(base44, device);
  if (!asset) return json({ success: false, error: 'Ativo vinculado nao encontrado' }, 404);
  const now = new Date().toISOString();
  const fromVersion = normalizeVersion(body.from_version || asset.agent_version);
  const targetVersion = normalizeVersion(body.target_version || asset.agent_update_target_version);
  const currentVersion = normalizeVersion(body.current_version || device.agent_version);
  const updaterVersion = normalizeVersion(body.updater_version || device.updater_version);
  const progress = Math.max(0, Math.min(100, Number(body.progress) || 0));
  const errorCode = clean(body.error_code, 120);
  const errorMessage = clean(body.error_message, 2000);
  let details: Record<string, unknown> = {};
  try {
    if (body.details && JSON.stringify(body.details).length <= 4000) details = body.details;
  } catch { }

  await base44.asServiceRole.entities.AgentUpdateEvent.create({
    event_id: eventId,
    device_id: device.device_id,
    asset_id: asset.id,
    client_id: device.client_id,
    hostname: device.hostname,
    from_version: fromVersion,
    target_version: targetVersion,
    updater_version: updaterVersion,
    status,
    progress,
    error_code: errorCode,
    error_message: errorMessage,
    occurred_at: now,
    details,
  });

  const retryAt = body.next_retry_at && Number.isFinite(new Date(body.next_retry_at).getTime())
    ? new Date(body.next_retry_at).toISOString()
    : undefined;
  const updateData: Record<string, unknown> = {
    agent_v5_enrolled: true,
    agent_updater_version: updaterVersion,
    agent_update_status: status,
    agent_update_target_version: targetVersion,
    agent_update_previous_version: fromVersion,
    agent_update_progress: status === 'succeeded' ? 100 : progress,
    agent_update_last_event_at: now,
    agent_update_error_code: errorCode,
    agent_update_last_error: errorMessage,
    ...(retryAt ? { agent_update_next_retry_at: retryAt } : {}),
  };
  if (status === 'installing') {
    updateData.agent_update_attempts = (Number(asset.agent_update_attempts) || 0) + 1;
  }
  if (status === 'succeeded') {
    updateData.agent_version = targetVersion || currentVersion;
    updateData.agent_update_completed_at = now;
    updateData.agent_update_next_retry_at = now;
    updateData.agent_update_desired_version = '';
  }
  if (status === 'rolled_back') {
    updateData.agent_version = currentVersion || fromVersion;
    updateData.agent_update_rollback_count = (Number(asset.agent_update_rollback_count) || 0) + 1;
  }
  await base44.asServiceRole.entities.Asset.update(asset.id, updateData);
  await base44.asServiceRole.entities.AgentDevice.update(device.id, {
    updater_version: updaterVersion,
    agent_version: status === 'succeeded' ? targetVersion : (status === 'rolled_back' ? currentVersion || fromVersion : currentVersion),
    last_authenticated_at: now,
  });
  await updateReleaseCounters(base44, body, status, now);
  return json({ success: true });
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405);
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = clean(body.action, 30);
    if (action === 'enroll') return await handleEnrollment(base44, body, req);

    const device = await authenticateDevice(base44, req);
    if (!device) return json({ success: false, error: 'Credencial do dispositivo invalida' }, 401);
    if (action === 'check') return await handleCheck(base44, device, body, req);
    if (action === 'report') return await handleReport(base44, device, body);
    return json({ success: false, error: 'Acao invalida' }, 400);
  } catch (error) {
    console.error('[AGENT_UPDATER]', error);
    return json({ success: false, error: 'Falha interna no plano de atualizacao' }, 500);
  }
});
