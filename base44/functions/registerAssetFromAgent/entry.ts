import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const LATEST_AGENT_VERSION = "4.10.11";

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);

    // Security: validate agent shared secret when configured
    const configuredSecret = Deno.env.get('AGENT_SHARED_SECRET');
    if (configuredSecret) {
      const agentSecret = req.headers.get('x-agent-secret');
      if (!agentSecret || agentSecret !== configuredSecret) {
        return Response.json({ success: false, error: 'Nao autorizado' }, { status: 200 });
      }
    }

    const {
      client_id, hostname, asset_type, operating_system, ip_local,
      manufacturer, model, serial_number, cpu, cpu_usage_pct, ram, memory_usage_pct, performance_collected_at, disk, agent_version, collected_at,
      network_adapters, installed_programs, disks, ram_modules, logged_in_user, local_users,
      anydesk_id, anydesk_password,
      public_ip, geo_city, geo_region, geo_country, geo_lat, geo_lng,
      is_virtual_machine, vm_hypervisor, virtualization_software,
    } = await req.json();

    if (!client_id || !hostname) {
      return Response.json({ success: false, error: 'client_id e hostname sao obrigatorios' }, { status: 200 });
    }

    const now = new Date().toISOString();
    const status = ip_local ? 'online' : 'offline';
    const normalizedAgentVersion = String(agent_version || '').replace(/^v/i, '');
    const updateSucceeded = normalizedAgentVersion === LATEST_AGENT_VERSION;

    // Buscar ativo existente pelo hostname + client_id (atualizar) ou criar novo
    const existing = await base44.asServiceRole.entities.Asset.filter({
      client_id,
      hostname,
    });

    // Buscar shared_with da empresa para espelhar no ativo
    let clientSharedWith = [];
    try {
      const client = await base44.asServiceRole.entities.Client.get(client_id);
      clientSharedWith = Array.isArray(client?.shared_with) ? client.shared_with : [];
    } catch { }

    const assetData = {
      client_id,
      hostname,
      asset_type: asset_type || 'Workstation',
      operating_system: operating_system || '',
      ip_local: ip_local || '',
      status,
      registered_by_agent: true,
      last_seen_at: now,
      manufacturer: manufacturer || '',
      model: model || '',
      serial_number: serial_number || '',
      cpu: cpu || '',
      ...(typeof cpu_usage_pct === 'number' ? { cpu_usage_pct: Math.max(0, Math.min(100, cpu_usage_pct)) } : {}),
      ram: ram || '',
      ...(typeof memory_usage_pct === 'number' ? { memory_usage_pct: Math.max(0, Math.min(100, memory_usage_pct)) } : {}),
      ...(performance_collected_at ? { performance_collected_at } : {}),
      disk: disk || '',
      agent_version: agent_version || LATEST_AGENT_VERSION,
      ...(updateSucceeded ? {
        agent_update_target_version: LATEST_AGENT_VERSION,
        agent_update_status: 'succeeded',
        agent_update_completed_at: now,
        agent_update_last_error: '',
        agent_update_lease_until: now,
        force_agent_update: false,
      } : {}),
      notes: collected_at ? `Ultima coleta do agente: ${collected_at}` : '',
      network_adapters: Array.isArray(network_adapters) ? network_adapters : [],
      installed_programs: Array.isArray(installed_programs) ? installed_programs : [],
      disks: Array.isArray(disks) ? disks : [],
      ram_modules: Array.isArray(ram_modules) ? ram_modules : [],
      logged_in_user: logged_in_user || '',
      ...(Array.isArray(local_users) ? { local_users: local_users.slice(0, 100) } : {}),
      anydesk_id: anydesk_id || '',
      anydesk_password: anydesk_password || '',
      public_ip: public_ip || '',
      geo_city: geo_city || '',
      geo_region: geo_region || '',
      geo_country: geo_country || '',
      geo_lat: typeof geo_lat === 'number' ? geo_lat : null,
      geo_lng: typeof geo_lng === 'number' ? geo_lng : null,
      shared_with: clientSharedWith,
      is_virtual_machine: is_virtual_machine === true,
      vm_hypervisor: vm_hypervisor || '',
      virtualization_software: Array.isArray(virtualization_software) ? virtualization_software : [],
    };

    let asset;
    if (existing && existing.length > 0) {
      // Atualizar ativo existente — preserva linked_user_email se já definido
      const existingAsset = existing[0];
      const updateData = { ...assetData };
      if (existingAsset.linked_user_email) {
        updateData.linked_user_email = existingAsset.linked_user_email;
      }
      if (!anydesk_id && existingAsset.anydesk_id) {
        updateData.anydesk_id = existingAsset.anydesk_id;
      }
      if (!anydesk_password && existingAsset.anydesk_password) {
        updateData.anydesk_password = existingAsset.anydesk_password;
      }
      if (Array.isArray(existingAsset.pending_uninstalls)) {
        const installedNames = new Set(
          assetData.installed_programs
            .map((program: any) => String(program?.name || '').trim().toLowerCase())
            .filter(Boolean)
        );
        updateData.pending_uninstalls = existingAsset.pending_uninstalls.filter((request: any) =>
          installedNames.has(String(request?.name || request || '').trim().toLowerCase())
        );
      }
      updateData.refresh_requested = false;
      asset = await base44.asServiceRole.entities.Asset.update(existingAsset.id, updateData);
    } else {
      // Criar novo ativo
      asset = await base44.asServiceRole.entities.Asset.create(assetData);

      // Healing: relinkar tickets que apontam para ativos inexistentes do mesmo cliente
      // (ocorre quando o agente é reinstalado e o ativo antigo foi removido/recriado)
      try {
        const clientTickets = await base44.asServiceRole.entities.SupportTicket.filter(
          { client_id },
          '-created_date',
          200
        );
        for (const t of clientTickets) {
          if (!t.asset_id) continue;
          // Verificar se o asset_id do ticket ainda existe
          let assetExists = true;
          try {
            await base44.asServiceRole.entities.Asset.get(t.asset_id);
          } catch {
            assetExists = false;
          }
          if (!assetExists) {
            await base44.asServiceRole.entities.SupportTicket.update(t.id, { asset_id: asset.id });
          }
        }
      } catch (healErr) {
        // Non-blocking: nao falhar o registro se o healing falhar
      }
    }

    return Response.json({ success: true, asset_id: asset.id });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
