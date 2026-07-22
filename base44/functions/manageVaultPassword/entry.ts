import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Unauthorized' }, { status: 200 });

    const body = await req.json();
    const action = body.action; // "check" | "setup" | "verify" | "change"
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

    // Helper: hash password with PBKDF2 + per-user salt (100k iterations)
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

      const salt = generateSalt();
      const hash = await hashPassword(password, salt);
      if (existing.length > 0) {
        await base44.asServiceRole.entities.VaultAccess.update(existing[0].id, { password_hash: hash, salt });
      } else {
        await base44.asServiceRole.entities.VaultAccess.create({ user_email: user.email, password_hash: hash, salt });
      }
      return Response.json({ success: true, message: 'Senha de cofre definida com sucesso' });
    }

    if (action === 'verify') {
      if (!password) {
        return Response.json({ success: false, error: 'Senha é obrigatória' }, { status: 200 });
      }
      if (existing.length === 0) {
        return Response.json({ success: false, error: 'not_setup', not_setup: true }, { status: 200 });
      }
      const storedSalt = existing[0].salt || '';
      const hash = await hashPassword(password, storedSalt);
      const valid = hash === existing[0].password_hash;
      return Response.json({ success: true, valid });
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

      const storedSalt = existing[0].salt || '';
      const currentHash = await hashPassword(currentPassword, storedSalt);
      if (currentHash !== existing[0].password_hash) {
        return Response.json({ success: false, error: 'Senha atual do cofre incorreta' }, { status: 200 });
      }
      if (currentPassword === password) {
        return Response.json({ success: false, error: 'A nova senha deve ser diferente da senha atual do cofre' }, { status: 200 });
      }
      if (password === loginPassword) {
        return Response.json({ success: false, error: 'A senha do cofre não pode ser igual à senha de login do painel' }, { status: 200 });
      }

      try {
        await base44.auth.loginViaEmailPassword(user.email, loginPassword);
      } catch (e) {
        return Response.json({ success: false, error: 'Senha de login incorreta. Digite sua senha atual do painel.' }, { status: 200 });
      }

      const newSalt = generateSalt();
      const newHash = await hashPassword(password, newSalt);
      await base44.asServiceRole.entities.VaultAccess.update(existing[0].id, { password_hash: newHash, salt: newSalt });
      return Response.json({ success: true, message: 'Senha do cofre alterada com sucesso' });
    }

    return Response.json({ success: false, error: 'Ação inválida' }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});