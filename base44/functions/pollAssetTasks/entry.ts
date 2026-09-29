import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  const emptyResp = { tasks: [] };
  try {
    if (req.method !== 'POST') {
      return Response.json(emptyResp, { status: 200 });
    }

    // Security: este endpoint devolve credenciais de storage e senhas de
    // criptografia — exige o segredo compartilhado do agente (fail-closed:
    // sem o segredo configurado, nenhuma tarefa e entregue)
    const configuredSecret = Deno.env.get('AGENT_SHARED_SECRET');
    const agentSecret = req.headers.get('x-agent-secret');
    if (!configuredSecret || !agentSecret || agentSecret !== configuredSecret) {
      console.warn('[TASK_POLL] requisicao rejeitada: segredo ausente ou invalido');
      return Response.json({ ...emptyResp, error: 'Nao autorizado' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { hostname, client_id } = await req.json();

    if (!hostname || !client_id) {
      return Response.json(emptyResp, { status: 200 });
    }

    // Tarefas de patch podem levar mais tempo; as demais expiram em 15 minutos.
    const assets = await base44.asServiceRole.entities.Asset.filter(
      { hostname, client_id },
      '-created_date',
      1
    );
    const asset = assets?.[0];
    if (!asset) {
      return Response.json(emptyResp, { status: 200 });
    }

    // Buscar tarefas pendentes para o ativo exato, evitando colisao de hostname entre empresas.
    const pending = await base44.asServiceRole.entities.AssetTask.filter(
      { asset_id: asset.id, status: 'pending' },
      '-created_date',
      50
    );

    if (!pending || pending.length === 0) {
      return Response.json(emptyResp, { status: 200 });
    }

    console.log(`[TASK_POLL] host=${hostname} asset_id=${asset.id} pending=${pending.length}`);

    // Retornar os dados para o agente executar, injetando credenciais em tempo de resposta
    // (credenciais NAO sao persistidas na entidade AssetTask por seguranca)
    const tasks = [];
    const patchTaskTypes = new Set([
      'windows_update_scan',
      'windows_update',
      'software_update_scan',
      'software_update_install',
    ]);
    for (const t of pending) {
      const createdAt = t.created_date ? new Date(t.created_date).getTime() : Date.now();
      const isBackupTask = String(t.task_type || '').startsWith('backup_');
      const timeoutMs = t.patch_policy_id
        ? 24 * 60 * 60 * 1000
        : patchTaskTypes.has(t.task_type) || isBackupTask ? 24 * 60 * 60 * 1000 : 15 * 60 * 1000;
      if (Number.isFinite(createdAt) && createdAt < Date.now() - timeoutMs) {
        await base44.asServiceRole.entities.AssetTask.update(t.id, {
          status: 'failed',
          result: { success: false, message: 'Tempo limite excedido - agente nao respondeu' },
          executed_at: new Date().toISOString(),
        }).catch(() => null);
        continue;
      }

      const p = t.parameters || {};
      const enrichedParams = { ...p };

      // Inject storage credentials from StorageConnection (not stored in task entity)
      if (p.storage_connection_id) {
        const storage = await base44.asServiceRole.entities.StorageConnection
          .get(p.storage_connection_id).catch(() => null);
        if (storage) {
          enrichedParams.endpoint = storage.endpoint || '';
          enrichedParams.region = storage.region || '';
          enrichedParams.bucket = storage.bucket || '';
          enrichedParams.access_key_id = storage.access_key_id || '';
          enrichedParams.secret_access_key = storage.secret_access_key || '';
          enrichedParams.smb_password = storage.smb_password || '';
          enrichedParams.cloud_access_token = storage.cloud_access_token || '';
        }
      }

      // Inject encryption password and database connection from BackupJob
      if (p.backup_job_id) {
        const job = await base44.asServiceRole.entities.BackupJob
          .get(p.backup_job_id).catch(() => null);
        if (job) {
          enrichedParams.encryption_password = job.encryption_password || '';
          enrichedParams.database_type = job.database_type || '';
          enrichedParams.database_connection_string = job.database_connection_string || '';
          enrichedParams.source_username = job.source_username || '';
          enrichedParams.source_password = job.source_password || '';
        }
      }

      tasks.push({
        id: t.id,
        task_type: t.task_type,
        parameters: enrichedParams,
      });
      if (tasks.length >= 10) break;
    }

    return Response.json({ tasks }, { status: 200 });
  } catch (error) {
    console.error('[TASK_POLL] falha:', error?.message || error);
    return Response.json({ ...emptyResp, error: error.message }, { status: 200 });
  }
});