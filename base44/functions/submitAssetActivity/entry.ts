import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const contentType = req.headers.get('content-type') || '';

    // Multipart: upload de screenshot (arquivo JPEG)
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const hostname = formData.get('hostname') || '';
      const client_id = formData.get('client_id') || '';
      const username = formData.get('username') || '';
      const file = formData.get('file');

      if (!hostname || !client_id || !file) {
        return Response.json({ success: false, error: 'hostname, client_id e file sao obrigatorios' }, { status: 200 });
      }

      const existing = await base44.asServiceRole.entities.Asset.filter({ client_id, hostname });
      if (!existing || existing.length === 0) {
        return Response.json({ success: false, error: 'Ativo nao encontrado' }, { status: 200 });
      }
      const asset = existing[0];
      const now = new Date().toISOString();

      const uploadFile = file instanceof File ? file : new File([file], 'screenshot.jpg', { type: 'image/jpeg' });
      const { file_url } = await base44.asServiceRole.integrations.Core.UploadFile({ file: uploadFile });

      await base44.asServiceRole.entities.AssetScreenshot.create({
        asset_id: asset.id,
        hostname,
        file_url,
        requested_by: asset.screenshot_requested_by || '',
        requested_at: asset.screenshot_requested_at || now,
        captured_at: now,
        username: username || asset.logged_in_user || '',
        retention_days: 90,
        expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      });

      await base44.asServiceRole.entities.Asset.bulkUpdate([{
        id: asset.id,
        last_seen_at: now,
        status: 'online',
        screenshot_requested: false,
      }]);

      return Response.json({ success: true });
    }

    const body = await req.json();
    const { hostname, client_id, activities, session, screenshot, username } = body;

    if (!hostname || !client_id) {
      return Response.json({ success: false, error: 'hostname e client_id sao obrigatorios' }, { status: 200 });
    }

    // Encontrar o ativo
    const existing = await base44.asServiceRole.entities.Asset.filter({ client_id, hostname });
    if (!existing || existing.length === 0) {
      return Response.json({ success: false, error: 'Ativo nao encontrado' }, { status: 200 });
    }
    const asset = existing[0];
    const now = new Date().toISOString();

    // Atualizar heartbeat
    await base44.asServiceRole.entities.Asset.update(asset.id, {
      last_seen_at: now,
      status: 'online',
    });

    // Processar sessao (login/logout)
    if (session) {
      if (session.logout_time) {
        // Fechar sessao aberta anterior
        const openSessions = await base44.asServiceRole.entities.AssetSession.filter(
          { asset_id: asset.id, logout_time: null },
          'login_time',
          50
        );
        for (const s of openSessions) {
          const loginTime = new Date(s.login_time);
          const logoutTime = new Date(session.logout_time);
          const duration_ms = logoutTime.getTime() - loginTime.getTime();
          await base44.asServiceRole.entities.AssetSession.update(s.id, {
            logout_time: session.logout_time,
            duration_ms: duration_ms > 0 ? duration_ms : 0,
          });
        }
      } else if (session.login_time) {
        // Nova sessao: fechar qualquer sessao aberta anterior primeiro
        const openSessions = await base44.asServiceRole.entities.AssetSession.filter(
          { asset_id: asset.id, logout_time: null },
          'login_time',
          50
        );
        for (const s of openSessions) {
          await base44.asServiceRole.entities.AssetSession.update(s.id, {
            logout_time: session.login_time,
            duration_ms: new Date(session.login_time).getTime() - new Date(s.login_time).getTime(),
          });
        }
        // Criar nova sessao
        await base44.asServiceRole.entities.AssetSession.create({
          asset_id: asset.id,
          hostname,
          username: session.username || username || '',
          login_time: session.login_time,
        });
      }
    }

    // Processar atividades (batch)
    if (activities && Array.isArray(activities) && activities.length > 0) {
      const records = activities.map((a) => ({
        asset_id: asset.id,
        hostname,
        username: a.username || username || '',
        app_name: a.app_name || 'unknown',
        window_title: a.window_title || '',
        category: a.category || 'application',
        started_at: a.started_at,
        ended_at: a.ended_at || a.started_at,
        duration_seconds: a.duration_seconds || 0,
      }));
      await base44.asServiceRole.entities.AssetActivity.bulkCreate(records);
    }

    // Processar screenshot
    if (screenshot) {
      try {
        // Converter base64 para Blob
        const base64Data = screenshot.includes(',') ? screenshot.split(',')[1] : screenshot;
        const binaryString = atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: 'image/png' });

        // Upload do arquivo
        const { file_url } = await base44.asServiceRole.integrations.Core.UploadFile({ file: blob });

        // Criar registro do screenshot
        await base44.asServiceRole.entities.AssetScreenshot.create({
          asset_id: asset.id,
          hostname,
          file_url,
          requested_by: asset.screenshot_requested_by || '',
          requested_at: asset.screenshot_requested_at || now,
          captured_at: now,
          username: username || asset.logged_in_user || '',
          retention_days: 90,
          expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
        });

        // Limpar flag de screenshot solicitado
        await base44.asServiceRole.entities.Asset.update(asset.id, {
          screenshot_requested: false,
        });
      } catch (ssErr) {
        // Non-blocking
      }
    }

    // Retornar flags para o agente saber o que fazer
    return Response.json({
      success: true,
      screenshot_requested: asset.screenshot_requested || false,
      activity_monitoring_enabled: asset.activity_monitoring_enabled !== false,
    });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
