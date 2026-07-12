import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);

    const {
      client_id, hostname, asset_type, operating_system, ip_local,
      manufacturer, model, serial_number, cpu, ram, disk, agent_version, collected_at,
    } = await req.json();

    if (!client_id || !hostname) {
      return Response.json({ success: false, error: 'client_id e hostname sao obrigatorios' }, { status: 200 });
    }

    // Determinar status: se tem IP local, considera online
    const status = ip_local ? 'online' : 'offline';

    // Buscar ativo existente pelo hostname + client_id (atualizar) ou criar novo
    const existing = await base44.asServiceRole.entities.Asset.filter({
      client_id,
      hostname,
    });

    const assetData = {
      client_id,
      hostname,
      asset_type: asset_type || 'Workstation',
      operating_system: operating_system || '',
      ip_local: ip_local || '',
      status,
      registered_by_agent: true,
      manufacturer: manufacturer || '',
      model: model || '',
      serial_number: serial_number || '',
      cpu: cpu || '',
      ram: ram || '',
      disk: disk || '',
      agent_version: agent_version || '',
      notes: collected_at ? `Ultima coleta do agente: ${collected_at}` : '',
    };

    let asset;
    if (existing && existing.length > 0) {
      // Atualizar ativo existente
      asset = await base44.asServiceRole.entities.Asset.update(existing[0].id, assetData);
    } else {
      // Criar novo ativo
      asset = await base44.asServiceRole.entities.Asset.create(assetData);
    }

    return Response.json({ success: true, asset_id: asset.id });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});