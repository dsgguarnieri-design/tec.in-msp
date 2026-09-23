import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { hasPermission } from '../../shared/permissions.ts';

// Retorna os dados de monitoramento (ativos, atividades, sessões, capturas,
// tarefas, alertas) que o usuário pode acessar. Bypassa a RLS de leitura das
// entidades de atividade para perfis não-admin com monitoring.read.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ success: false, error: "Unauthorized" }, {status:401});
    if (!hasPermission(user, "monitoring.read")) return Response.json({success:false,error:"Permissão monitoring.read obrigatória"},{status:403});

    const body = await req.json().catch(() => ({}));
    const includeDemo = body?.include_demo === true;
    // Nunca use filtro vazio no modo demo: estas consultas rodam como service
    // role e, sem este isolamento, também retornariam registros de produção.
    const baseFilter = includeDemo ? { is_demo: true } : { is_demo: { $ne: true } };
    const isAdmin = user.role === "admin";

    // Determina ativos acessíveis
    let assets: any[] = [];
    let clients: any[] = [];
    if (isAdmin) {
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

    const idSet = new Set(assets.map((a) => a.id));

    const [allActivities, allSessions, allScreenshots] = await Promise.all([
      base44.asServiceRole.entities.AssetActivity.filter(baseFilter, "-started_at", 1000).catch(() => []),
      base44.asServiceRole.entities.AssetSession.filter(baseFilter, "-login_time", 800).catch(() => []),
      base44.asServiceRole.entities.AssetScreenshot.filter(baseFilter, "-captured_at", 60).catch(() => []),
    ]);

    let tasks: any[] = [];
    let alerts: any[] = [];
    if (isAdmin) {
      [tasks, alerts] = await Promise.all([
        base44.asServiceRole.entities.AssetTask.list("-created_date", 300).catch(() => []),
        base44.asServiceRole.entities.MonitoringAlert.filter(baseFilter, "-updated_date", 200).catch(() => []),
      ]);
    }

    assets = assets.map(asset => Object.fromEntries(Object.entries(asset).filter(([key]) => !/password|secret|token|credential/i.test(key))));
    return Response.json({
      success: true,
      assets,
      clients,
      activities: allActivities.filter((a) => idSet.has(a.asset_id)),
      sessions: allSessions.filter((s) => idSet.has(s.asset_id)),
      screenshots: allScreenshots.filter((s) => idSet.has(s.asset_id)),
      tasks: tasks.filter((t) => idSet.has(t.asset_id)),
      alerts: alerts.filter((a) => idSet.has(a.asset_id)),
    });
  } catch (error) {
    return Response.json({ success: false, error: error.message });
  }
});
