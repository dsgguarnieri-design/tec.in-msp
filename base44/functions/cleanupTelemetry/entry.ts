import { createClientFromRequest } from 'npm:@base44/sdk@0.8.20';

const DAY_MS = 24 * 60 * 60 * 1000;

function clampRetention(value: unknown) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 90;
  return Math.min(3650, Math.max(7, Math.floor(parsed)));
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Acesso restrito a administradores.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const retentionDays = clampRetention(body.retention_days);
    const includeDemo = body.include_demo === true;
    const cutoff = Date.now() - retentionDays * DAY_MS;
    const screenshots = await base44.asServiceRole.entities.AssetScreenshot.list('-captured_at', 2000);
    const expired = (screenshots || []).filter((item: any) => {
      if (!includeDemo && item.is_demo === true) return false;
      const explicitExpiry = item.expires_at ? new Date(item.expires_at).getTime() : NaN;
      const capturedAt = item.captured_at ? new Date(item.captured_at).getTime() : NaN;
      return Number.isFinite(explicitExpiry) ? explicitExpiry <= Date.now() : Number.isFinite(capturedAt) && capturedAt <= cutoff;
    });

    let deleted = 0;
    const failures: string[] = [];
    for (const item of expired.slice(0, 500)) {
      try {
        await base44.asServiceRole.entities.AssetScreenshot.delete(item.id);
        deleted += 1;
      } catch (error) {
        failures.push(`${item.id}: ${error instanceof Error ? error.message : 'falha desconhecida'}`);
      }
    }

    return Response.json({
      success: failures.length === 0,
      retention_days: retentionDays,
      found: expired.length,
      deleted,
      remaining: Math.max(0, expired.length - deleted),
      failures: failures.slice(0, 10),
      note: 'A limpeza remove os registros expirados. A exclusao fisica do arquivo depende da politica de armazenamento configurada no Base44.',
    });
  } catch (error) {
    return Response.json(
      { success: false, error: error instanceof Error ? error.message : 'Falha ao executar a politica de retencao.' },
      { status: 500 },
    );
  }
});
