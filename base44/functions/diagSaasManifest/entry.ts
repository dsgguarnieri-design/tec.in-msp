import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { loadManifest } from "../../shared/saasUpload.ts";

// Funcao diagnostica temporaria: mede o tamanho do manifesto de uma fonte SaaS
// para investigar estouro de memoria na finalizacao do backup.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'restrito a administradores' }, { status: 200 });
    }
    const body = await req.json().catch(() => ({}));
    const source = await base44.asServiceRole.entities.SaaSSource.get(body.source_id);
    const storage = await base44.asServiceRole.entities.StorageConnection.get(source.destination_storage_id);
    const latest = await loadManifest(storage, source, 'manifest-latest').catch(() => null);
    const files = latest?.files || {};
    const keys = Object.keys(files);
    const lens = keys.map(k => JSON.stringify(files[k]).length).sort((a, b) => b - a);
    const full = await loadManifest(storage, source, 'manifest-lastfull').catch(() => null);
    return Response.json({
      success: true,
      entradas_latest: keys.length,
      bytes_latest: latest ? JSON.stringify(latest).length : 0,
      maior_entrada_bytes: lens[0] || 0,
      media_entrada_bytes: Math.round(lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length)),
      entradas_lastfull: Object.keys(full?.files || {}).length,
      bytes_lastfull: full ? JSON.stringify(full).length : 0,
      mail_state_bytes: latest?.mail_state ? JSON.stringify(latest.mail_state).length : 0,
      tem_delta: !!latest?.delta,
    }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: String(error.message || error) }, { status: 200 });
  }
});