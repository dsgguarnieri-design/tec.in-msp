import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || (user.role !== 'admin' && user.role !== 'tecnico')) {
      return Response.json({ success: false, error: 'Não autorizado' }, { status: 401 });
    }

    const { asset_id, path } = await req.json();

    if (!asset_id) {
      return Response.json({ success: false, error: 'asset_id é obrigatório' }, { status: 200 });
    }

    let asset;
    try {
      asset = await base44.asServiceRole.entities.Asset.get(asset_id);
    } catch (error) {
      if (error.status === 404 || error.response?.status === 404) {
        return Response.json({ success: false, error: 'Ativo não encontrado' }, { status: 404 });
      }
      throw error;
    }
    if (!asset) {
      return Response.json({ success: false, error: 'Ativo não encontrado' }, { status: 200 });
    }

    // Criar tarefa de browse
    const task = await base44.asServiceRole.entities.AssetTask.create({
      asset_id,
      hostname: asset.hostname || '',
      task_type: 'browse_folders',
      parameters: { path: path || '' },
      status: 'pending',
      requested_by: 'folder_explorer',
    });

    console.log(`[FOLDER_BROWSE] task=${task.id} asset_id=${asset_id} path=${path || '<drives>'}`);

    // Aguardar o agente processar (ate 90 segundos)
    const maxAttempts = 45;
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      const updated = await base44.asServiceRole.entities.AssetTask.get(task.id);
      if (updated && updated.status === 'completed') {
        const folders = updated.result?.folders || [];
        const files = updated.result?.files || [];
        console.log(`[FOLDER_BROWSE] concluido task=${task.id} folders=${folders.length} files=${files.length}`);
        await base44.asServiceRole.entities.AssetTask.delete(task.id).catch(() => null);
        return Response.json({
          success: true,
          folders,
          files,
        }, { status: 200 });
      }
      if (updated && updated.status === 'failed') {
        await base44.asServiceRole.entities.AssetTask.delete(task.id).catch(() => null);
        return Response.json({
          success: false,
          error: updated.result?.message || 'Falha ao listar pastas',
        }, { status: 200 });
      }
    }

    // Timeout - limpar tarefa pendente
    console.warn(`[FOLDER_BROWSE] timeout task=${task.id} asset_id=${asset_id}`);
    await base44.asServiceRole.entities.AssetTask.delete(task.id).catch(() => null);
    return Response.json({
      success: false,
      error: 'Tempo limite excedido. O agente não confirmou a tarefa de navegação. Tente novamente em instantes.',
    }, { status: 200 });
  } catch (error) {
    const rateLimited = error.status === 429 || error.response?.status === 429 || /rate limit|too many requests|429/i.test(error.message || '');
    return Response.json({
      success: false,
      error: rateLimited ? 'Limite temporário de consultas. Aguarde alguns segundos e clique em atualizar.' : error.message,
    }, { status: rateLimited ? 429 : 500, headers: rateLimited ? { 'Retry-After': '5' } : {} });
  }
});