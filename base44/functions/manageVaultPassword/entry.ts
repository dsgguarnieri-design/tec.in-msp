import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Unauthorized' }, { status: 200 });

    const body = await req.json();
    const action = body.action; // "check" | "setup" | "verify" | "change" | "reset"
    const password = body.password; // senha do cofre
    const currentPassword = body.current_password; // senha atual do cofre
    const loginPassword = body.login_password; // senha de login do painel (para validar na criação)

    if (!action) {
      return Response.json({ success: false, error: 'action é obrigatório' }, { status: 200 });
    }

    // Helper: generate random per-user salt
    const generateSalt = () => {
      const saltBytes = new Uint8Array(16);
      crypto.getRandomValues(saltBytes);
      return Array.from(saltBytes).map(b => b.toString(16).padStart(2, '0')).join('');
    };

    // Hash atual: PBKDF2 + salt individual (100 mil iterações).
    const hashPassword = async (pwd, salt) => {
      const encoder = new TextEncoder();
      const keyMaterial = await crypto.subtle.importKey(
        'raw', encoder.encode(pwd), 'PBKDF2', false, ['deriveBits']
      );
      const hashBuffer = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: encoder.encode(salt), iterations: 100000, hash: 'SHA-256' },
        keyMaterial, 256
      );
      return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
    };

    // Hash usado pelas versões antigas. Mantido somente para migração transparente.
    const hashLegacyPassword = async (pwd) => {
      const encoder = new TextEncoder();
      const data = encoder.encode(pwd + ':sentix_vault_salt_2026');
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
    };

    const verifyStoredPassword = async (pwd, record) => {
      if (record.salt) {
        const currentHash = await hashPassword(pwd, record.salt);
        return { valid: currentHash === record.password_hash, needsUpgrade: false };
      }

      const legacyHash = await hashLegacyPassword(pwd);
      const valid = legacyHash === record.password_hash;
      return { valid, needsUpgrade: valid };
    };

    const saveCurrentHash = async (record, pwd) => {
      const salt = generateSalt();
      const passwordHash = await hashPassword(pwd, salt);
      const values = { password_hash: passwordHash, salt, hash_version: 2 };
      if (record) {
        await base44.asServiceRole.entities.VaultAccess.update(record.id, values);
      } else {
        await base44.asServiceRole.entities.VaultAccess.create({ user_email: user.email, ...values });
      }
    };

    const validateLoginPassword = async (pwd) => {
      if (!pwd) return false;
      try {
        await base44.auth.loginViaEmailPassword(user.email, pwd);
        return true;
      } catch {
        return false;
      }
    };

    // Busca registro de acesso do cofre do usuário
    const existing = await base44.asServiceRole.entities.VaultAccess.filter({ user_email: user.email });

    if (action === 'check') {
      return Response.json({ success: true, has_password: existing.length > 0 });
    }

    if (action === 'setup') {
      if (!password || password.length < 4) {
        return Response.json({ success: false, error: 'A senha do cofre deve ter pelo menos 4 caracteres' }, { status: 200 });
      }
      if (!loginPassword) {
        return Response.json({ success: false, error: 'É necessário informar sua senha de login para validar' }, { status: 200 });
      }

      // Verifica que a senha do cofre é diferente da senha de login
      if (password === loginPassword) {
        return Response.json({ success: false, error: 'A senha do cofre NÃO pode ser igual à senha de login do painel' }, { status: 200 });
      }

      // Verifica a senha de login tentando autenticar
      try {
        await base44.auth.loginViaEmailPassword(user.email, loginPassword);
      } catch (e) {
        return Response.json({ success: false, error: 'Senha de login incorreta. Digite sua senha de login atual do painel.' }, { status: 200 });
      }

      await saveCurrentHash(existing[0], password);
      return Response.json({ success: true, message: 'Senha de cofre definida com sucesso' });
    }

    if (action === 'verify') {
      if (!password) {
        return Response.json({ success: false, error: 'Senha é obrigatória' }, { status: 200 });
      }
      if (existing.length === 0) {
        return Response.json({ success: false, error: 'not_setup', not_setup: true }, { status: 200 });
      }
      const verification = await verifyStoredPassword(password, existing[0]);
      if (verification.needsUpgrade) {
        await saveCurrentHash(existing[0], password);
      }
      return Response.json({ success: true, valid: verification.valid, migrated: verification.needsUpgrade });
    }

    if (action === 'change') {
      if (existing.length === 0) {
        return Response.json({ success: false, error: 'Senha do cofre ainda não configurada', not_setup: true }, { status: 200 });
      }
      if (!currentPassword) {
        return Response.json({ success: false, error: 'Informe a senha atual do cofre' }, { status: 200 });
      }
      if (!password || password.length < 4) {
        return Response.json({ success: false, error: 'A nova senha do cofre deve ter pelo menos 4 caracteres' }, { status: 200 });
      }
      if (!loginPassword) {
        return Response.json({ success: false, error: 'Informe sua senha de login atual' }, { status: 200 });
      }

      const currentVerification = await verifyStoredPassword(currentPassword, existing[0]);
      if (!currentVerification.valid) {
        return Response.json({ success: false, error: 'Senha atual do cofre incorreta' }, { status: 200 });
      }
      if (currentPassword === password) {
        return Response.json({ success: false, error: 'A nova senha deve ser diferente da senha atual do cofre' }, { status: 200 });
      }
      if (password === loginPassword) {
        return Response.json({ success: false, error: 'A senha do cofre não pode ser igual à senha de login do painel' }, { status: 200 });
      }

      if (!(await validateLoginPassword(loginPassword))) {
        return Response.json({ success: false, error: 'Senha de login incorreta. Digite sua senha atual do painel.' }, { status: 200 });
      }

      await saveCurrentHash(existing[0], password);
      return Response.json({ success: true, message: 'Senha do cofre alterada com sucesso' });
    }

    if (action === 'reset') {
      if (user.role !== 'admin') {
        return Response.json({ success: false, error: 'A redefinição sem a senha atual é restrita a administradores' }, { status: 200 });
      }
      if (!password || password.length < 4) {
        return Response.json({ success: false, error: 'A nova senha do cofre deve ter pelo menos 4 caracteres' }, { status: 200 });
      }
      if (!loginPassword) {
        return Response.json({ success: false, error: 'Informe sua senha de login atual' }, { status: 200 });
      }
      if (password === loginPassword) {
        return Response.json({ success: false, error: 'A senha do cofre não pode ser igual à senha de login do painel' }, { status: 200 });
      }
      if (!(await validateLoginPassword(loginPassword))) {
        return Response.json({ success: false, error: 'Senha de login incorreta. Digite sua senha atual do painel.' }, { status: 200 });
      }

      await saveCurrentHash(existing[0], password);
      return Response.json({ success: true, message: 'Senha do cofre redefinida com sucesso' });
    }

    return Response.json({ success: false, error: 'Ação inválida' }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});
