/**
 * Criptografia client-side para exportação/importação segura de credenciais do cofre.
 * Usa AES-GCM derivado de uma senha fornecida pelo usuário via PBKDF2.
 */

const encoder = new TextEncoder();

const deriveKey = async (password, salt) => {
  const keyMaterial = await crypto.subtle.importKey(
    "raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 200000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

/**
 * Encripta uma lista de credenciais com uma senha fornecida pelo usuário.
 * Retorna um JSON string pronto para download.
 */
export const encryptExport = async (credentials, password) => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = JSON.stringify({
    version: 1,
    exported_at: new Date().toISOString(),
    credentials
  });
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key, encoder.encode(plaintext)
  );
  const combined = new Uint8Array(salt.length + iv.length + ciphertext.byteLength);
  combined.set(salt, 0);
  combined.set(iv, salt.length);
  combined.set(new Uint8Array(ciphertext), salt.length + iv.length);
  return btoa(String.fromCharCode(...combined));
};

/**
 * Descripta um arquivo de exportação (para uso futuro/importação).
 */
export const decryptImport = async (base64Data, password) => {
  const combined = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
  const salt = combined.slice(0, 16);
  const iv = combined.slice(16, 28);
  const ciphertext = combined.slice(28);
  const key = await deriveKey(password, salt);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(decrypted));
};

/**
 * Gera uma senha forte aleatória.
 */
export const generateStrongPassword = (length = 16) => {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*-_+=";
  const all = upper + lower + digits + symbols;
  const random = new Uint32Array(length);
  crypto.getRandomValues(random);
  const chars = [
    upper[random[0] % upper.length],
    lower[random[1] % lower.length],
    digits[random[2] % digits.length],
    symbols[random[3] % symbols.length],
  ];
  for (let i = 4; i < length; i += 1) {
    chars.push(all[random[i] % all.length]);
  }
  // Embaralha
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = random[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
};