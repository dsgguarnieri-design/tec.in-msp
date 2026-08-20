import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

function canReadSustainability(user: any) {
  if (user?.role === 'admin') return true;
  const override = user?.permissions?.['sustainability.read'];
  if (typeof override === 'boolean') return override;
  return user?.role === 'gestor';
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Não autorizado.' }, { status: 401 });
    if (!canReadSustainability(user)) {
      return Response.json({ success: false, error: 'Sem autorização para acessar TI Verde.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const includeDemo = body?.include_demo === true;
    const baseFilter = includeDemo ? { is_demo: true } : { is_demo: { $ne: true } };
    const [allClients, allAssets, allItems, allMaintenance, allTickets] = await Promise.all([
      base44.asServiceRole.entities.Client.filter(baseFilter, 'name', 500),
      base44.asServiceRole.entities.Asset.filter(baseFilter, 'hostname', 2000),
      base44.asServiceRole.entities.PatrimonioItem.filter(baseFilter, '-created_date', 2000),
      base44.asServiceRole.entities.AssetMaintenance.list('-performed_date', 2000),
      base44.asServiceRole.entities.SupportTicket.filter(baseFilter, '-created_date', 2000),
    ]);

    let clients = allClients || [];
    if (user.role !== 'admin') {
      const email = String(user.email || '').trim().toLowerCase();
      clients = clients.filter((client: any) =>
        (client.shared_with || []).some((entry: string) => String(entry || '').trim().toLowerCase() === email)
      );
    }

    const clientIds = new Set(clients.map((client: any) => client.id));
    const assets = (allAssets || []).filter((asset: any) => clientIds.has(asset.client_id));
    const assetIds = new Set(assets.map((asset: any) => asset.id));
    const items = (allItems || []).filter((item: any) => clientIds.has(item.client_id));
    const maintenance = (allMaintenance || []).filter((record: any) => assetIds.has(record.asset_id));
    const tickets = (allTickets || []).filter((ticket: any) => clientIds.has(ticket.client_id));

    return Response.json({ success: true, clients, assets, items, maintenance, tickets });
  } catch (error) {
    return Response.json(
      { success: false, error: error instanceof Error ? error.message : 'Falha ao carregar os indicadores de TI Verde.' },
      { status: 500 },
    );
  }
});
