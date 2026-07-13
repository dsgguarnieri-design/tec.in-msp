import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  const emptyResp = { tasks: [] };
  try {
    if (req.method !== 'POST') {
      return Response.json(emptyResp, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const { hostname, client_id } = await req.json();

    if (!hostname || !client_id) {
      return Response.json(emptyResp, { status: 200 });
    }

    // Buscar tarefas pendentes para este hostname
    const pending = await base44.asServiceRole.entities.AssetTask.filter(
      { hostname, status: 'pending' },
      '-created_date',
      10
    );

    if (!pending || pending.length === 0) {
      return Response.json(emptyResp, { status: 200 });
    }

    // Marcar como "em andamento" para evitar re-pegar a mesma tarefa
    // Retornar os dados para o agente executar
    const tasks = pending.map(t => ({
      id: t.id,
      task_type: t.task_type,
      parameters: t.parameters || {},
    }));

    return Response.json({ tasks }, { status: 200 });
  } catch (error) {
    return Response.json({ ...emptyResp, error: error.message }, { status: 200 });
  }
});