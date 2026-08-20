import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });

    const body = await req.json();
    const action = body.action;

    // Busca o cliente validando acesso do usuário (RLS filtra para não-admins).
    const fetchClient = async (clientId: string) => {
      if (!clientId) return null;
      try {
        return user.role === 'admin'
          ? await base44.asServiceRole.entities.Client.get(clientId)
          : await base44.entities.Client.get(clientId);
      } catch { return null; }
    };

    if (action === 'create' || action === 'update') {
      const item = body.item || {};
      const clientId = action === 'create' ? item.client_id : body.client_id;
      if (!clientId) return Response.json({ success: false, error: 'Selecione a empresa.' }, { status: 200 });
      if (!item.name || !String(item.name).trim()) return Response.json({ success: false, error: 'Informe o nome do item.' }, { status: 200 });

      const client = await fetchClient(clientId);
      if (!client) return Response.json({ success: false, error: 'Empresa não encontrada ou sem acesso.' }, { status: 200 });

      // Para update, validar acesso ao item existente.
      if (action === 'update') {
        if (!body.id) return Response.json({ success: false, error: 'ID do item obrigatório.' }, { status: 200 });
        let existing;
        try { existing = await base44.asServiceRole.entities.PatrimonioItem.get(body.id); } catch { existing = null; }
        if (!existing) return Response.json({ success: false, error: 'Item não encontrado.' }, { status: 200 });
      }

      const sharedWith = Array.isArray(client.shared_with) ? client.shared_with : [];
      const payload = {
        client_id: client.id,
        client_name: client.name || client.company || '',
        patrimony_tag: String(item.patrimony_tag || '').trim(),
        name: String(item.name).trim(),
        category: item.category || 'outro',
        manufacturer: String(item.manufacturer || '').trim(),
        model: String(item.model || '').trim(),
        serial_number: String(item.serial_number || '').trim(),
        location: String(item.location || '').trim(),
        responsible_person: String(item.responsible_person || '').trim(),
        responsible_email: String(item.responsible_email || '').trim(),
        purchase_date: item.purchase_date || '',
        purchase_value: typeof item.purchase_value === 'number' && Number.isFinite(item.purchase_value) ? item.purchase_value : null,
        useful_life_years: typeof item.useful_life_years === 'number' && Number.isFinite(item.useful_life_years) ? item.useful_life_years : 5,
        warranty_expiration: item.warranty_expiration || '',
        status: item.status || 'em_uso',
        refurbished: item.refurbished === true,
        disposal_date: item.disposal_date || '',
        disposal_method: String(item.disposal_method || '').trim(),
        disposal_vendor: String(item.disposal_vendor || '').trim(),
        disposal_certificate_url: String(item.disposal_certificate_url || '').trim(),
        energy_notes: String(item.energy_notes || '').trim(),
        notes: String(item.notes || '').trim(),
        photo_url: String(item.photo_url || '').trim(),
        invoice_url: String(item.invoice_url || '').trim(),
        invoice_name: String(item.invoice_name || '').trim(),
        linked_asset_id: String(item.linked_asset_id || '').trim(),
        shared_with: sharedWith,
        is_demo: client.is_demo === true,
      };

      if (action === 'create') {
        const created = await base44.asServiceRole.entities.PatrimonioItem.create(payload);
        return Response.json({ success: true, item: created }, { status: 200 });
      }
      const updated = await base44.asServiceRole.entities.PatrimonioItem.update(body.id, payload);
      return Response.json({ success: true, item: updated }, { status: 200 });
    }

    if (action === 'delete') {
      if (!body.id) return Response.json({ success: false, error: 'ID do item obrigatório.' }, { status: 200 });
      let existing;
      try { existing = await base44.asServiceRole.entities.PatrimonioItem.get(body.id); } catch { existing = null; }
      if (!existing) return Response.json({ success: false, error: 'Item não encontrado.' }, { status: 200 });
      if (user.role !== 'admin') {
        const client = await fetchClient(existing.client_id);
        if (!client) return Response.json({ success: false, error: 'Sem acesso a este item.' }, { status: 200 });
      }
      await base44.asServiceRole.entities.PatrimonioItem.delete(body.id);
      return Response.json({ success: true }, { status: 200 });
    }

    if (action === 'setInvoice') {
      if (!body.id) return Response.json({ success: false, error: 'ID do item obrigatório.' }, { status: 200 });
      let existing;
      try { existing = await base44.asServiceRole.entities.PatrimonioItem.get(body.id); } catch { existing = null; }
      if (!existing) return Response.json({ success: false, error: 'Item não encontrado.' }, { status: 200 });
      if (user.role !== 'admin') {
        const client = await fetchClient(existing.client_id);
        if (!client) return Response.json({ success: false, error: 'Sem acesso a este item.' }, { status: 200 });
      }
      const updated = await base44.asServiceRole.entities.PatrimonioItem.update(body.id, {
        invoice_url: String(body.invoice_url || '').trim(),
        invoice_name: String(body.invoice_name || '').trim(),
      });
      return Response.json({ success: true, item: updated }, { status: 200 });
    }

    return Response.json({ success: false, error: 'Ação inválida.' }, { status: 200 });
  } catch (error) {
    console.error('managePatrimonio error:', error.message);
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
