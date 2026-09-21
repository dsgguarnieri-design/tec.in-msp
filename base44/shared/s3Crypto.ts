// ============================================================
// Helpers compartilhados: assinatura AWS SigV4 (S3) + AES-256-CBC
// Usados por dispatchSaaSBackup, verifySaaSBackup e outras
// funcoes de backup cloud-to-cloud.
// ============================================================

export function assertPublicEndpoint(endpoint) {
  const epHost = (endpoint || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!epHost) throw new Error('Endpoint de storage obrigatorio');
  // SSRF protection: block private/internal IP addresses
  const ssrfBlocked = /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2[0-9]|3[01])\.)/;
  if (ssrfBlocked.test(epHost) || epHost === 'localhost' || epHost === '0.0.0.0') {
    throw new Error('Endpoint de storage interno bloqueado');
  }
  return epHost;
}

async function sha256Hex(data) {
  const buf = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return bufToHex(hash);
}

async function hmacSha256(key, data) {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
}

export function bufToHex(buf) {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// Codificacao de caminho conforme SigV4: apenas A-Z a-z 0-9 - _ . ~ ficam
// literais; todo o restante e percent-encoded (UTF-8). '/' separa segmentos.
export function encodeS3Path(objectKey) {
  const encodeSegment = (seg) =>
    encodeURIComponent(seg).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return String(objectKey || '').split('/').map(encodeSegment).join('/');
}

async function signRequest(method, epHost, bucket, canonicalUri, canonicalQuery, payloadHash, accessKey, secretKey, region) {
  const regionVal = String(region || 'us-east-1').toLowerCase() || 'us-east-1';
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const canonicalHeaders = `host:${epHost}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = `${method}\n${canonicalUri}\n${canonicalQuery}\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;

  const crHash = await sha256Hex(canonicalRequest);
  const scope = `${dateStamp}/${regionVal}/s3/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${crHash}`;

  const encoder = new TextEncoder();
  const kDate = await hmacSha256(encoder.encode('AWS4' + secretKey), dateStamp);
  const kRegion = await hmacSha256(kDate, regionVal);
  const kService = await hmacSha256(kRegion, 's3');
  const kSigning = await hmacSha256(kService, 'aws4_request');
  const signature = bufToHex(await hmacSha256(kSigning, stringToSign));

  return {
    headers: {
      'Authorization': `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    },
  };
}

// ============================================================
// S3 PUT Object (upload)
// ============================================================
export async function s3Upload(endpoint, region, bucket, accessKey, secretKey, objectKey, fileData) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');

  const payloadHash = await sha256Hex(fileData);
  const canonicalUri = `/${bucket}/${encodeS3Path(objectKey)}`;
  const { headers } = await signRequest('PUT', epHost, bucket, canonicalUri, '', payloadHash, accessKey, secretKey, region);

  const resp = await fetch(`https://${epHost}${canonicalUri}`, {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/octet-stream' },
    body: fileData,
  });
  if (resp.status >= 200 && resp.status < 300) return true;
  const errText = await resp.text().catch(() => '');
  throw new Error(`S3 PUT ${resp.status}: ${errText.slice(0, 250)}`);
}

// ============================================================
// S3 ListObjectsV2 (GET)
// ============================================================
export async function s3ListObjects(endpoint, region, bucket, accessKey, secretKey, prefix) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');

  const emptyHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  // Em query string o valor precisa de percent-encoding completo ('/' -> %2F),
  // senao a assinatura recalculada pelo servidor difere (SignatureDoesNotMatch)
  const encodedPrefix = encodeURIComponent(prefix);
  const canonicalQuery = `list-type=2&max-keys=10&prefix=${encodedPrefix}`;
  const { headers } = await signRequest('GET', epHost, bucket, `/${bucket}`, canonicalQuery, emptyHash, accessKey, secretKey, region);

  const resp = await fetch(`https://${epHost}/${bucket}?list-type=2&prefix=${encodedPrefix}&max-keys=10`, {
    method: 'GET',
    headers,
  });
  if (!resp.ok) throw new Error(`S3 ListObjects falhou: ${resp.status}`);

  const xmlText = await resp.text();
  const keys = [];
  const keyRegex = /<Key>([^<]+)<\/Key>/g;
  let match;
  while ((match = keyRegex.exec(xmlText)) !== null) {
    keys.push(match[1]);
  }
  return keys;
}

// ============================================================
// S3 GET Object (download)
// ============================================================
export async function s3Download(endpoint, region, bucket, accessKey, secretKey, objectKey) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');

  const emptyHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const canonicalUri = `/${bucket}/${encodeS3Path(objectKey)}`;
  const { headers } = await signRequest('GET', epHost, bucket, canonicalUri, '', emptyHash, accessKey, secretKey, region);

  const resp = await fetch(`https://${epHost}${canonicalUri}`, {
    method: 'GET',
    headers,
  });
  if (!resp.ok) throw new Error(`S3 Download falhou: ${resp.status}`);
  return await resp.arrayBuffer();
}

// ============================================================
// Criptografia AES-256-CBC (IV 16 bytes + ciphertext,
// chave derivada via SHA-256 da senha) — mesmo padrao do agente
// ============================================================
export async function encryptData(plaintext, password) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(password));
  const iv = crypto.getRandomValues(new Uint8Array(16));
  const cryptoKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-CBC' }, false, ['encrypt']);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, cryptoKey, plaintext);
  const result = new Uint8Array(iv.length + ciphertext.byteLength);
  result.set(iv, 0);
  result.set(new Uint8Array(ciphertext), iv.length);
  return result.buffer;
}

export async function decryptData(ciphertext, password) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(password));
  const iv = new Uint8Array(ciphertext.slice(0, 16));
  const encryptedData = ciphertext.slice(16);
  const cryptoKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-CBC' }, false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-CBC', iv }, cryptoKey, encryptedData);
}