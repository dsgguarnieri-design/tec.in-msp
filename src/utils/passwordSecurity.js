/**
 * Validação de força de senha para a Central do Cliente.
 * Regras: mínimo 8 caracteres, 1 maiúscula, 1 minúscula, 1 número e 1 símbolo.
 */

export const PASSWORD_RULES = [
  { test: (pw) => pw.length >= 8, label: "Mínimo de 8 caracteres" },
  { test: (pw) => /[A-Z]/.test(pw), label: "Uma letra maiúscula" },
  { test: (pw) => /[a-z]/.test(pw), label: "Uma letra minúscula" },
  { test: (pw) => /[0-9]/.test(pw), label: "Um número" },
  { test: (pw) => /[^A-Za-z0-9]/.test(pw), label: "Um caractere especial" },
];

export function validatePassword(password) {
  const failures = PASSWORD_RULES.filter((r) => !r.test(password));
  return {
    valid: failures.length === 0,
    failures: failures.map((f) => f.label),
  };
}

export function passwordStrength(password) {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return Math.min(score, 4);
}