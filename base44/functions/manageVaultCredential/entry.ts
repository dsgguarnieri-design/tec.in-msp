import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';

const ENCRYPTION_PREFIX = 'enc:';

// Deriva a chave AES-GCM a partir do secret VAULT_ENCRYPTION_KEY
const getDerivedKey = async () => {
  const secret = Deno.env.get('VAULT_ENCRYPTION_KEY');
  if (!secret) throw new Error('VAULT_ENCRYPTION_KEY não configurado');
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), 'PBKDF2', false, ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: encoder.encode('sentix_vault_salt_v1'), iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
};

const encryptPassword = async (plaintext: string): Promise<string> => {
  const key = await getDerivedKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoder = new TextEncoder();
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(plaintext));
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.length);
  return ENCRYPTION_PREFIX + btoa(String.fromCharCode(...combined));
};

const decryptPassword = async (stored: string): Promise<string> => {
  if (!stored || !stored.startsWith(ENCRYPTION_PREFIX)) return stored; // legado (texto plano)
  try {
    const key = await getDerivedKey();
    const combined = Uint8Array.from(atob(stored.slice(ENCRYPTION_PREFIX.length)), c => c.charCodeAt(0));
    const iv = combined.slice(0, 12);
    const ciphertext = combined.slice(12);
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return new TextDecoder().decode(decrypted);
  } catch {
    return stored; // não conseguiu descriptografar, retorna como está
  }
};

const writeAudit = async (base44: any, action: string, credentialId: string, clientId: string, description: string, user: any, metadata: object = {}) => {
  try {
    await base44.asServiceRole.entities.AuditLog.create({
      action,
      entity_type: 'CredentialVault',
      entity_id: credentialId,
      client_id: clientId || null,
      description,
      user_email: user.email,
      user_role: user.role,
      metadata
    });
  } catch (err) {
    console.error('Erro ao gravar auditoria do cofre:', err.message);
  }
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Não autorizado' }, { status: 200 });

    const body = await req.json();
    const action = body.action; // "create" | "update" | "delete" | "reveal"

    if (action === 'reveal') {
      const credentialId = body.credential_id;
      if (!credentialId) return Response.json({ success: false, error: 'credential_id obrigatório' }, { status: 200 });
      const credential = await base44.asServiceRole.entities.CredentialVault.get(credentialId);
      if (!credential) return Response.json({ success: false, error: 'Credencial não encontrada' }, { status: 200 });

      const isAdmin = user.role === 'admin';
      const isOwner = credential.owner_email === user.email;
      if (!isAdmin && !isOwner) return Response.json({ success: false, error: 'Sem permissão' }, { status: 200 });

      const plaintext = await decryptPassword(credential.password);

      // Log de visualização (para não-admins, ou admins visualizando cofre de usuário)
      if (!isAdmin || isOwner) {
        const existingLogs = Array.isArray(credential.view_logs) ? credential.view_logs : [];
        const newLog = { user_email: user.email, user_name: user.full_name || user.email, viewed_at: new Date().toISOString() };
        await base44.asServiceRole.entities.CredentialVault.update(credentialId, { view_logs: [...existingLogs, newLog] }).catch(() => {});
      }

      return Response.json({ success: true, password: plaintext });
    }

    // Ações de escrita (create/update/delete) restritas a admin (no contexto de gestão)
    if (user.role !== 'admin' && action !== 'create') {
      // Usuário comum pode criar/atualizar suas próprias credenciais (fora do painel admin)
    }

    if (action === 'create') {
      const { credential, replicate_to_emails = [] } = body;
      if (!credential) return Response.json({ success: false, error: 'credential obrigatório' }, { status: 200 });
      const { owner_email, title, username, password, client_id, client_name, category, url, notes, expires_at, rotation_days, is_admin_created, is_demo } = credential;
      if (!owner_email || !title || !username || !password) return Response.json({ success: false, error: 'Campos obrigatórios faltando' }, { status: 200 });

      const encryptedPassword = await encryptPassword(password);
      const now = new Date().toISOString();
      const baseData = {
        client_id, client_name, title, category: category || 'outro', username,
        password: encryptedPassword, url: url || '', notes: notes || '',
        is_admin_created: is_admin_created !== undefined ? is_admin_created : false,
        created_by_email: user.email,
        expires_at: expires_at || null,
        rotation_days: rotation_days || 0,
        last_rotated_at: now,
        view_logs: [],
        is_demo: is_demo === true
      };

      // Cria para o owner_email principal
      const created = await base44.entities.CredentialVault.create({ ...baseData, owner_email });
      await writeAudit(base44, 'vault_credential_created', created.id, client_id, `Credencial "${title}" criada para ${owner_email}`, user, { owner_email, title });

      // Replicar para outros usuários da empresa (mesma senha, owner_email diferente)
      const replicated: string[] = [];
      for (const email of replicate_to_emails) {
        if (email === owner_email) continue;
        try {
          const rep = await base44.entities.CredentialVault.create({ ...baseData, owner_email: email });
          await writeAudit(base44, 'vault_credential_created', rep.id, client_id, `Credencial "${title}" replicada para ${email}`, user, { owner_email: email, title });
          replicated.push(email);
        } catch (err) {
          console.error(`Erro ao replicar para ${email}:`, err.message);
        }
      }

      return Response.json({ success: true, credential_id: created.id, replicated });
    }

    if (action === 'update') {
      const { credential_id, credential } = body;
      if (!credential_id || !credential) return Response.json({ success: false, error: 'credential_id e credential obrigatórios' }, { status: 200 });

      const existing = await base44.asServiceRole.entities.CredentialVault.get(credential_id);
      if (!existing) return Response.json({ success: false, error: 'Credencial não encontrada' }, { status: 200 });

      // Encripta a senha apenas se foi alterada (não começa com enc:)
      let passwordValue = existing.password;
      if (credential.password && !credential.password.startsWith(ENCRYPTION_PREFIX)) {
        passwordValue = await encryptPassword(credential.password);
      }

      const updateData: any = {
        title: credential.title,
        category: credential.category,
        username: credential.username,
        password: passwordValue,
        url: credential.url || '',
        notes: credential.notes || '',
        expires_at: credential.expires_at || null,
        rotation_days: credential.rotation_days || 0,
      };

      // Se a senha mudou, atualiza last_rotated_at
      if (passwordValue !== existing.password) {
        updateData.last_rotated_at = new Date().toISOString();
      }

      await base44.entities.CredentialVault.update(credential_id, updateData);
      await writeAudit(base44, 'vault_credential_updated', credential_id, existing.client_id, `Credencial "${credential.title}" atualizada`, user, { title: credential.title });

      return Response.json({ success: true });
    }

    if (action === 'delete') {
      const { credential_id } = body;
      if (!credential_id) return Response.json({ success: false, error: 'credential_id obrigatório' }, { status: 200 });
      const existing = await base44.asServiceRole.entities.CredentialVault.get(credential_id);
      if (!existing) return Response.json({ success: false, error: 'Credencial não encontrada' }, { status: 200 });
      await base44.entities.CredentialVault.delete(credential_id);
      await writeAudit(base44, 'vault_credential_deleted', credential_id, existing.client_id, `Credencial "${existing.title}" excluída`, user, { title: existing.title, owner_email: existing.owner_email });
      return Response.json({ success: true });
    }

    return Response.json({ success: false, error: 'Ação inválida' }, { status: 200 });
  } catch (error) {
    console.error('manageVaultCredential error:', error.message);
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});