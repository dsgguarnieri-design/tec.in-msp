import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

/**
 * Verifica se um usuário deve ser bloqueado no horário atual baseado no agendamento configurado.
 * Esta função é chamada pelo agente para determinar se deve bloquear o acesso do usuário.
 */
Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const { asset_id, hostname, client_id, user_email } = await req.json();

    if ((!asset_id && !hostname) || !user_email) {
      return Response.json({ success: false, error: 'asset_id/hostname e user_email são obrigatórios' }, { status: 400 });
    }

    // Buscar o ativo
    let asset;
    if (asset_id) {
      asset = await base44.asServiceRole.entities.Asset.get(asset_id);
    } else if (hostname && client_id) {
      const assets = await base44.asServiceRole.entities.Asset.filter({ hostname, client_id }, '-created_date', 1);
      asset = assets[0];
    }
    if (!asset) {
      return Response.json({ success: false, error: 'Ativo não encontrado' }, { status: 404 });
    }

    const blockSchedule = asset.block_schedule || [];

    // Encontrar agendamento para este usuário
    const userSchedule = blockSchedule.find((s: any) => s.user_email === user_email);
    if (!userSchedule) {
      // Usuário não tem bloqueio configurado
      return Response.json({ success: true, should_block: false });
    }

    // Obter hora e dia atual (em horário local da máquina)
    const now = new Date();
    const dayOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][now.getDay()];
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    // Verificar se o dia atual está na lista de dias bloqueados
    const isDayBlocked = userSchedule.days.includes(dayOfWeek);
    if (!isDayBlocked) {
      return Response.json({ success: true, should_block: false });
    }

    // Verificar se a hora atual está dentro do intervalo de bloqueio
    const isTimeBlocked = currentTime >= userSchedule.start_time && currentTime < userSchedule.end_time;

    return Response.json({
      success: true,
      should_block: isTimeBlocked,
      reason: isTimeBlocked ? `Usuário bloqueado de ${userSchedule.start_time} a ${userSchedule.end_time}` : null,
    });
  } catch (error) {
    console.error('Error checking user block schedule:', error);
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
});
