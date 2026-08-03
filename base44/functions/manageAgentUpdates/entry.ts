import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status });
}

function clean(value: unknown, max = 500) {
  return String(value || '').trim().slice(0, max);
}

function normalizeVersion(value: unknown) {
  return clean(value, 40).replace(/^v/i, '');
}

function randomToken(bytes = 32) {
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = '';
  for (const byte of raw) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function validateHttpsUrl(value: unknown) {
  try {
    const url = new URL(clean(value, 2000));
    return url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

async function dashboard(base44: any) {
  const [assets, devices, releases, events] = await Promise.all([
    base44.asServiceRole.entities.Asset.list('-updated_date', 500),
    base44.asServiceRole.entities.AgentDevice.list('-last_authenticated_at', 500),
    base44.asServiceRole.entities.AgentRelease.list('-published_at', 100),
    base44.asServiceRole.entities.AgentUpdateEvent.list('-occurred_at', 300),
  ]);
  const deviceMap = new Map((devices || []).map((device: any) => [device.asset_id, device]));
  const rows = (assets || [])
    .filter((asset: any) => asset.registered_by_agent || asset.agent_v5_enrolled)
    .map((asset: any) => {
      const device = deviceMap.get(asset.id);
      return {
        id: asset.id,
        client_id: asset.client_id,
        hostname: asset.hostname,
        status: asset.status,
        last_seen_at: asset.last_seen_at,
        agent_version: asset.agent_version,
        v5_enrolled: asset.agent_v5_enrolled === true,
        updater_version: asset.agent_updater_version || device?.updater_version || '',
        channel: asset.agent_update_channel || device?.channel || 'stable',
        update_status: asset.agent_update_status || 'idle',
        target_version: asset.agent_update_target_version || '',
        previous_version: asset.agent_update_previous_version || '',
        desired_version: asset.agent_update_desired_version || '',
        progress: Number(asset.agent_update_progress) || 0,
        attempts: Number(asset.agent_update_attempts) || 0,
        next_retry_at: asset.agent_update_next_retry_at || '',
        last_event_at: asset.agent_update_last_event_at || '',
        error_code: asset.agent_update_error_code || '',
        last_error: asset.agent_update_last_error || '',
        rollback_count: Number(asset.agent_update_rollback_count) || 0,
        device_enabled: device ? device.enabled !== false : false,
        device_last_authenticated_at: device?.last_authenticated_at || '',
      };
    });
  return {
    success: true,
    assets: rows,
    releases: (releases || []).map((release: any) => ({ ...release })),
    events: (events || []).map((event: any) => ({ ...event })),
    summary: {
      total: rows.length,
      enrolled: rows.filter((row: any) => row.v5_enrolled).length,
      succeeded: rows.filter((row: any) => row.update_status === 'succeeded').length,
      active: rows.filter((row: any) => ['queued', 'downloading', 'verifying', 'staged', 'installing', 'validating', 'rolling_back'].includes(row.update_status)).length,
      failed: rows.filter((row: any) => ['failed', 'rolled_back'].includes(row.update_status)).length,
    },
  };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') return json({ success: false, error: 'Acesso restrito a administradores' }, 403);
    const body = await req.json().catch(() => ({}));
    const action = clean(body.action, 50);

    if (action === 'dashboard') return json(await dashboard(base44));

    if (action === 'create_enrollment_token') {
      const clientId = clean(body.client_id, 120);
      const channel = ['internal', 'pilot', 'stable'].includes(body.channel) ? body.channel : 'stable';
      const expiresHours = Math.max(1, Math.min(168, Number(body.expires_hours) || 24));
      const maxUses = Math.max(1, Math.min(500, Number(body.max_uses) || 1));
      const client = clientId ? await base44.asServiceRole.entities.Client.get(clientId).catch(() => null) : null;
      if (!client) return json({ success: false, error: 'Empresa nao encontrada' }, 404);
      const token = randomToken(32);
      await base44.asServiceRole.entities.AgentEnrollmentToken.create({
        token_hash: await sha256Hex(token),
        client_id: clientId,
        channel,
        expires_at: new Date(Date.now() + expiresHours * 60 * 60 * 1000).toISOString(),
        max_uses: maxUses,
        used_count: 0,
        revoked: false,
        created_by: user.email,
      });
      return json({ success: true, enrollment_token: token, expires_hours: expiresHours, max_uses: maxUses });
    }

    if (action === 'create_release') {
      const version = normalizeVersion(body.version);
      const channel = ['internal', 'pilot', 'stable'].includes(body.channel) ? body.channel : 'internal';
      const artifactUrl = validateHttpsUrl(body.artifact_url);
      const sha256 = clean(body.sha256, 64).toLowerCase();
      if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) return json({ success: false, error: 'Versao SemVer invalida' }, 400);
      if (!artifactUrl) return json({ success: false, error: 'A URL do pacote deve usar HTTPS' }, 400);
      if (!/^[a-f0-9]{64}$/.test(sha256)) return json({ success: false, error: 'SHA-256 invalido' }, 400);
      const duplicates = await base44.asServiceRole.entities.AgentRelease.filter({ version, channel });
      if (duplicates?.length) return json({ success: false, error: 'Ja existe um release com esta versao e canal' }, 409);
      const status = body.publish === true ? 'published' : 'draft';
      const thumbprint = clean(body.publisher_thumbprint, 120).replace(/\s/g, '').toUpperCase();
      if (status === 'published' && !/^[A-F0-9]{40,64}$/.test(thumbprint)) {
        return json({ success: false, error: 'Informe o thumbprint do certificado antes de publicar' }, 400);
      }
      const release = await base44.asServiceRole.entities.AgentRelease.create({
        version,
        channel,
        status,
        artifact_url: artifactUrl,
        sha256,
        file_size: Math.max(0, Number(body.file_size) || 0),
        entry_point: clean(body.entry_point, 200) || 'SentixAgent.exe',
        service_name: clean(body.service_name, 100) || 'SentixAgent',
        health_timeout_seconds: Math.max(30, Math.min(900, Number(body.health_timeout_seconds) || 120)),
        publisher: clean(body.publisher, 200) || 'TEC.IN MSP',
        publisher_thumbprint: thumbprint,
        min_updater_version: normalizeVersion(body.min_updater_version) || '1.0.0',
        rollout_percentage: Math.max(0, Math.min(100, Number(body.rollout_percentage) || 0)),
        failure_threshold_percentage: Math.max(0.1, Math.min(100, Number(body.failure_threshold_percentage) || 2)),
        mandatory: body.mandatory === true,
        release_notes: clean(body.release_notes, 8000),
        success_count: 0,
        failure_count: 0,
        rollback_count: 0,
        ...(status === 'published' ? { published_at: new Date().toISOString() } : {}),
        created_by: user.email,
      });
      return json({ success: true, release });
    }

    if (action === 'update_release') {
      const release = await base44.asServiceRole.entities.AgentRelease.get(clean(body.release_id, 120)).catch(() => null);
      if (!release) return json({ success: false, error: 'Release nao encontrado' }, 404);
      const nextStatus = ['draft', 'published', 'paused', 'retired'].includes(body.status) ? body.status : release.status;
      const thumbprint = clean(body.publisher_thumbprint ?? release.publisher_thumbprint, 120).replace(/\s/g, '').toUpperCase();
      if (nextStatus === 'published' && !/^[A-F0-9]{40,64}$/.test(thumbprint)) {
        return json({ success: false, error: 'Release sem certificado Authenticode configurado' }, 400);
      }
      const updated = await base44.asServiceRole.entities.AgentRelease.update(release.id, {
        status: nextStatus,
        rollout_percentage: Math.max(0, Math.min(100, Number(body.rollout_percentage ?? release.rollout_percentage) || 0)),
        failure_threshold_percentage: Math.max(0.1, Math.min(100, Number(body.failure_threshold_percentage ?? release.failure_threshold_percentage) || 2)),
        publisher_thumbprint: thumbprint,
        mandatory: body.mandatory === undefined ? release.mandatory === true : body.mandatory === true,
        ...(nextStatus === 'published' && !release.published_at ? { published_at: new Date().toISOString() } : {}),
        ...(nextStatus === 'paused' ? { paused_at: new Date().toISOString() } : {}),
      });
      return json({ success: true, release: updated });
    }

    if (action === 'retry_asset') {
      const asset = await base44.asServiceRole.entities.Asset.get(clean(body.asset_id, 120)).catch(() => null);
      if (!asset) return json({ success: false, error: 'Ativo nao encontrado' }, 404);
      await base44.asServiceRole.entities.Asset.update(asset.id, {
        agent_update_status: 'queued',
        agent_update_next_retry_at: new Date().toISOString(),
        agent_update_last_error: '',
        agent_update_error_code: '',
        agent_update_progress: 0,
      });
      return json({ success: true });
    }

    if (action === 'rollback_asset') {
      const asset = await base44.asServiceRole.entities.Asset.get(clean(body.asset_id, 120)).catch(() => null);
      if (!asset) return json({ success: false, error: 'Ativo nao encontrado' }, 404);
      const previousVersion = normalizeVersion(body.version || asset.agent_update_previous_version);
      if (!previousVersion) return json({ success: false, error: 'O ativo nao possui versao anterior registrada' }, 400);
      const release = await base44.asServiceRole.entities.AgentRelease.filter({ version: previousVersion, status: 'published' });
      if (!release?.length) return json({ success: false, error: 'A versao anterior nao esta publicada' }, 400);
      await base44.asServiceRole.entities.Asset.update(asset.id, {
        agent_update_desired_version: previousVersion,
        agent_update_target_version: previousVersion,
        agent_update_status: 'queued',
        agent_update_next_retry_at: new Date().toISOString(),
        agent_update_progress: 0,
        agent_update_last_error: '',
        agent_update_error_code: '',
      });
      return json({ success: true, target_version: previousVersion });
    }

    if (action === 'set_channel') {
      const assetId = clean(body.asset_id, 120);
      const channel = ['internal', 'pilot', 'stable'].includes(body.channel) ? body.channel : '';
      if (!channel) return json({ success: false, error: 'Canal invalido' }, 400);
      const devices = await base44.asServiceRole.entities.AgentDevice.filter({ asset_id: assetId });
      if (!devices?.length) return json({ success: false, error: 'Ativo ainda nao inscrito no atualizador v5' }, 400);
      await base44.asServiceRole.entities.AgentDevice.update(devices[0].id, { channel });
      await base44.asServiceRole.entities.Asset.update(assetId, { agent_update_channel: channel });
      return json({ success: true });
    }

    return json({ success: false, error: 'Acao invalida' }, 400);
  } catch (error) {
    console.error('[MANAGE_AGENT_UPDATES]', error);
    return json({ success: false, error: 'Falha interna na administracao de atualizacoes' }, 500);
  }
});
