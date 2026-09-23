import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { hasPermission } from '../../shared/permissions.ts';

// Retorna os ativos e empresas que o usuário pode acessar.
// Admin vê tudo; demais perfis veem os ativos das empresas cujo
// shared_with inclui seu e-mail (ou ativos vinculados ao seu e-mail).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ success: false, error: "Unauthorized" }, {status:401});
    if (!hasPermission(user, "assets.read")) return Response.json({success:false,error:"Permissão assets.read obrigatória"},{status:403});

    const body = await req.json().catch(() => ({}));
    const includeDemo = body?.include_demo === true;
    // Os dois modos precisam ser mutuamente exclusivos. Um filtro vazio no
    // modo demonstração faria o service role devolver produção e demo juntos.
    const baseFilter = includeDemo ? { is_demo: true } : { is_demo: { $ne: true } };

    let assets: any[] = [];
    let clients: any[] = [];

    if (user.role === "admin") {
      [assets, clients] = await Promise.all([
        base44.asServiceRole.entities.Asset.filter(baseFilter, "-updated_date", 2000),
        base44.asServiceRole.entities.Client.filter(baseFilter, "-updated_date", 500),
      ]);
    } else {
      const email = (user.email || "").toLowerCase();
      const [allClients, allAssets] = await Promise.all([
        base44.asServiceRole.entities.Client.filter(baseFilter, "-updated_date", 500),
        base44.asServiceRole.entities.Asset.filter(baseFilter, "-updated_date", 2000),
      ]);
      const clientIds = new Set(
        allClients
          .filter((c) => (c.shared_with || []).some((e) => (e || "").toLowerCase() === email))
          .map((c) => c.id)
      );
      clients = allClients.filter((c) => clientIds.has(c.id));
      assets = allAssets.filter(
        (a) => clientIds.has(a.client_id) || (a.linked_user_email || "").toLowerCase() === email
      );
    }

    assets = assets.map(asset => Object.fromEntries(Object.entries(asset).filter(([key]) => !/password|secret|token|credential/i.test(key))));
    return Response.json({ success: true, assets, clients });
  } catch (error) {
    return Response.json({ success: false, error: error.message });
  }
});
