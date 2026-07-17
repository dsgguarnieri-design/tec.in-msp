import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Unauthorized' }, { status: 200 });

    const body = await req.json();
    const credentialId = body.credential_id;

    if (!credentialId) {
      return Response.json({ success: false, error: 'credential_id é obrigatório' }, { status: 200 });
    }

    // Busca a credencial via service role para ler shared_with
    const credential = await base44.asServiceRole.entities.CredentialVault.get(credentialId);

    if (!credential) {
      return Response.json({ success: false, error: 'Credencial não encontrada' }, { status: 200 });
    }

    // Verifica autorização: admin OU e-mail no shared_with
    const isAdmin = user.role === 'admin';
    const isShared = Array.isArray(credential.shared_with) && credential.shared_with.includes(user.email);

    if (!isAdmin && !isShared) {
      return Response.json({ success: false, error: 'Sem permissão para visualizar esta credencial' }, { status: 200 });
    }

    // Adiciona o log de visualização
    const existingLogs = Array.isArray(credential.view_logs) ? credential.view_logs : [];
    const newLog = {
      user_email: user.email,
      user_name: user.full_name || user.email,
      viewed_at: new Date().toISOString()
    };

    await base44.asServiceRole.entities.CredentialVault.update(credentialId, {
      view_logs: [...existingLogs, newLog]
    });

    return Response.json({ success: true, log: newLog });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});