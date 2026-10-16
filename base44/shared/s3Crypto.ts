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

function s3ErrorCode(xmlText) {
  return String(xmlText || '').match(/<Code>([^<]+)<\/Code>/)?.[1] || '';
}

export async function s3ValidateConnection(endpoint, region, bucket, accessKey, secretKey) {
  const epHost = assertPublicEndpoint(String(endpoint || '').trim());
  const bucketName = String(bucket || '').trim();
  const keyId = String(accessKey || '').trim();
  const secret = String(secretKey || '');

  if (!bucketName) throw new Error('Bucket obrigatório');
  if (!keyId || !secret) throw new Error('Access Key ID e Secret Access Key são obrigatórias');
  if (keyId.includes('@')) {
    throw new Error('Access Key ID inválida: informe a chave gerada pelo provedor S3, não o e-mail da conta');
  }
  if (/\s/.test(keyId) || keyId.length < 12 || keyId.length > 128) {
    throw new Error('Access Key ID inválida: verifique a chave gerada pelo provedor S3');
  }

  const emptyHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const prefix = encodeURIComponent('__sentix_connection_test__');
  const canonicalQuery = `list-type=2&max-keys=1&prefix=${prefix}`;
  const { headers } = await signRequest('GET', epHost, bucketName, `/${bucketName}`, canonicalQuery, emptyHash, keyId, secret, region);
  const resp = await fetch(`https://${epHost}/${bucketName}?${canonicalQuery}`, {
    method: 'GET',
    headers,
    // O runtime Edge usado pelo Base44 aceita apenas "follow" ou "manual".
    // Mantemos os redirects bloqueados usando "manual" e a checagem !ok abaixo.
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    const code = s3ErrorCode(body);
    if (code === 'InvalidAccessKeyId') throw new Error('Access Key ID não reconhecida pelo provedor S3');
    if (code === 'SignatureDoesNotMatch') throw new Error('Secret Access Key inválida ou região incorreta');
    if (code === 'NoSuchBucket') throw new Error('Bucket não encontrado neste endpoint');
    if (code === 'AccessDenied') throw new Error('Credenciais sem permissão para listar o bucket');
    throw new Error(`Falha ao validar o storage S3 (${resp.status}${code ? ` - ${code}` : ''})`);
  }

  // O backup precisa escrever e a retenção precisa apagar. Uma listagem bem-sucedida
  // não comprova essas permissões, então criamos e removemos um objeto mínimo.
  const probeKey = `__sentix_connection_test__/probe-${crypto.randomUUID()}`;
  const canonicalUri = `/${bucketName}/${encodeS3Path(probeKey)}`;
  const probeData = new TextEncoder().encode('sentix-storage-validation');
  const probeHash = await sha256Hex(probeData);
  const { headers: putHeaders } = await signRequest('PUT', epHost, bucketName, canonicalUri, '', probeHash, keyId, secret, region);
  const putResp = await fetch(`https://${epHost}${canonicalUri}`, {
    method: 'PUT',
    headers: { ...putHeaders, 'Content-Type': 'application/octet-stream' },
    body: probeData,
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
  });
  if (!putResp.ok) {
    const body = await putResp.text().catch(() => '');
    const code = s3ErrorCode(body);
    if (code === 'AccessDenied') throw new Error('Credenciais sem permissão para gravar no bucket');
    if (putResp.status === 507) throw new Error('Cota de armazenamento do provedor excedida (507) — verifique o plano ou a cobrança da conta no provedor S3; a conexão em si está acessível');
    throw new Error(`Falha ao testar a gravação no storage S3 (${putResp.status}${code ? ` - ${code}` : ''})`);
  }

  const { headers: deleteHeaders } = await signRequest('DELETE', epHost, bucketName, canonicalUri, '', emptyHash, keyId, secret, region);
  const deleteResp = await fetch(`https://${epHost}${canonicalUri}`, {
    method: 'DELETE',
    headers: deleteHeaders,
    redirect: 'manual',
    signal: AbortSignal.timeout(30000),
  });
  if (!deleteResp.ok) {
    const body = await deleteResp.text().catch(() => '');
    const code = s3ErrorCode(body);
    throw new Error(`A gravação funcionou, mas as credenciais não podem excluir objetos (${deleteResp.status}${code ? ` - ${code}` : ''})`);
  }
  return true;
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
// Download limitado em memória, com proteção contra mudança do objeto entre blocos.
export async function s3DownloadRange(endpoint, region, bucket, accessKey, secretKey, objectKey, start, end, expectedEtag) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || end-start+1 > 4*1024*1024+16) throw new Error('Intervalo S3 inválido');
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatório');
  const uri = `/${bucket}/${encodeS3Path(objectKey)}`;
  const emptyHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const {headers} = await signRequest('GET',epHost,bucket,uri,'',emptyHash,accessKey,secretKey,region);
  const response = await fetch(`https://${epHost}${uri}`,{
    headers:{...headers,Range:`bytes=${start}-${end}`,...(expectedEtag ? {'If-Match':expectedEtag} : {})},
    redirect:'manual',signal:AbortSignal.timeout(45000)
  });
  const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('Content-Range') || '');
  const etag = response.headers.get('ETag');
  if (response.status !== 206 || !match || Number(match[1]) !== start || Number(match[2]) !== Math.min(end,Number(match[3])-1) || !etag || (expectedEtag && etag !== expectedEtag)) {
    await response.body?.cancel();
    throw new Error(response.status === 412 ? 'O backup mudou durante a restauração; reinicie o download' : 'Storage não confirmou o intervalo solicitado');
  }
  const expectedLength = Number(match[2])-start+1;
  const reader = response.body.getReader();
  const parts = []; let length = 0;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > expectedLength) throw new Error('Storage excedeu o tamanho solicitado');
      parts.push(value);
    }
  } catch (error) { await reader.cancel(); throw error; }
  if (length !== expectedLength) throw new Error('Download incompleto');
  const bytes = new Uint8Array(length); let position = 0;
  for (const part of parts) { bytes.set(part,position); position += part.length; }
  return {bytes,total:Number(match[3]),etag};
}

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
// S3 Multipart Upload. `parts` e um async iterable de ArrayBuffer
// (partes 1..N, em ordem); partes intermediarias >= 5 MB, a ultima
// pode ser menor. Permite streaming de arquivos grandes sem
// carrega-los inteiro na memoria do worker.
// ============================================================
const MULTIPART_CHUNK_BYTES = 8 * 1024 * 1024; // multiplo de 16 (AES-CBC)
const EMPTY_PAYLOAD_HASH = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

async function s3InitiateMultipart(epHost, region, bucket, accessKey, secretKey, canonicalUri) {
  const { headers } = await signRequest('POST', epHost, bucket, canonicalUri, 'uploads=', EMPTY_PAYLOAD_HASH, accessKey, secretKey, region);
  const resp = await fetch(`https://${epHost}${canonicalUri}?uploads=`, { method: 'POST', headers });
  if (!resp.ok) throw new Error(`S3 InitiateMultipart ${resp.status}: ${(await resp.text()).slice(0, 250)}`);
  const xml = await resp.text();
  const match = String(xml).match(/<UploadId>([^<]+)<\/UploadId>/);
  if (!match) throw new Error('S3 InitiateMultipart: UploadId ausente');
  return match[1];
}

async function s3UploadPart(epHost, region, bucket, accessKey, secretKey, canonicalUri, uploadId, partNumber, partData) {
  const payloadHash = await sha256Hex(partData);
  const canonicalQuery = `partNumber=${partNumber}&uploadId=${encodeURIComponent(uploadId)}`;
  const { headers } = await signRequest('PUT', epHost, bucket, canonicalUri, canonicalQuery, payloadHash, accessKey, secretKey, region);
  const resp = await fetch(`https://${epHost}${canonicalUri}?${canonicalQuery}`, { method: 'PUT', headers, body: partData });
  if (!resp.ok) throw new Error(`S3 UploadPart ${partNumber} ${resp.status}: ${(await resp.text()).slice(0, 250)}`);
  const etag = resp.headers.get('ETag');
  if (!etag) throw new Error('S3 UploadPart não confirmou ETag');
  return etag;
}

async function s3CompleteMultipart(epHost, region, bucket, accessKey, secretKey, canonicalUri, uploadId, etags) {
  const partsXml = etags.map((etag, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${etag}</ETag></Part>`).join('');
  const body = `<CompleteMultipartUpload>${partsXml}</CompleteMultipartUpload>`;
  const payloadHash = await sha256Hex(body);
  const canonicalQuery = `uploadId=${encodeURIComponent(uploadId)}`;
  const { headers } = await signRequest('POST', epHost, bucket, canonicalUri, canonicalQuery, payloadHash, accessKey, secretKey, region);
  const resp = await fetch(`https://${epHost}${canonicalUri}?${canonicalQuery}`, { method: 'POST', headers, body });
  const result = await resp.text();
  if (!resp.ok || /<Error[>\s]/.test(result) || !/<CompleteMultipartUploadResult[>\s]/.test(result)) throw new Error(`S3 CompleteMultipart não confirmado (${resp.status})`);
}

async function s3AbortMultipart(epHost, region, bucket, accessKey, secretKey, canonicalUri, uploadId) {
  try {
    const canonicalQuery = `uploadId=${encodeURIComponent(uploadId)}`;
    const { headers } = await signRequest('DELETE', epHost, bucket, canonicalUri, canonicalQuery, EMPTY_PAYLOAD_HASH, accessKey, secretKey, region);
    await fetch(`https://${epHost}${canonicalUri}?${canonicalQuery}`, { method: 'DELETE', headers });
  } catch (_e) { /* melhor esforco */ }
}

function concatBytes(a, b) {
  const result = new Uint8Array(a.length + b.length);
  result.set(a, 0);
  result.set(b, a.length);
  return result.buffer;
}

// secondary (opcional): { endpoint, region, bucket, access_key_id, secret_access_key }
export async function s3MultipartUploadParts(endpoint, region, bucket, accessKey, secretKey, objectKey, parts, secondary = null) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  const canonicalUri = `/${bucket}/${encodeS3Path(objectKey)}`;
  const uploadId = await s3InitiateMultipart(epHost, region, bucket, accessKey, secretKey, canonicalUri);

  let sec = null;
  if (secondary) {
    try {
      const secHost = assertPublicEndpoint(secondary.endpoint);
      const secUri = `/${secondary.bucket}/${encodeS3Path(objectKey)}`;
      sec = {
        host: secHost, region: secondary.region, bucket: secondary.bucket,
        accessKey: secondary.access_key_id, secretKey: secondary.secret_access_key,
        uri: secUri,
        uploadId: await s3InitiateMultipart(secHost, secondary.region, secondary.bucket, secondary.access_key_id, secondary.secret_access_key, secUri),
      };
    } catch (error) {
      await s3AbortMultipart(epHost, region, bucket, accessKey, secretKey, canonicalUri, uploadId);
      throw new Error(`Falha ao iniciar réplica DR: ${error.message}`);
    }
  }

  try {
    const etags = [];
    const secEtags = [];
    let partNumber = 0;
    for await (const partData of parts) {
      partNumber++;
      etags.push(await s3UploadPart(epHost, region, bucket, accessKey, secretKey, canonicalUri, uploadId, partNumber, partData));
      if (sec && sec.uploadId) {
        secEtags.push(await s3UploadPart(sec.host, sec.region, sec.bucket, sec.accessKey, sec.secretKey, sec.uri, sec.uploadId, partNumber, partData));
      }
    }
    if (partNumber === 0) throw new Error('Nenhuma parte gerada para upload multipart');

    if (sec && sec.uploadId) {
      if (secEtags.length !== partNumber || !secEtags.every(t => t)) throw new Error('Partes da réplica DR incompletas');
      await s3CompleteMultipart(sec.host, sec.region, sec.bucket, sec.accessKey, sec.secretKey, sec.uri, sec.uploadId, secEtags);
    }
    await s3CompleteMultipart(epHost, region, bucket, accessKey, secretKey, canonicalUri, uploadId, etags);
    return true;
  } catch (error) {
    await s3AbortMultipart(epHost, region, bucket, accessKey, secretKey, canonicalUri, uploadId);
    if (sec && sec.uploadId) await s3AbortMultipart(sec.host, sec.region, sec.bucket, sec.accessKey, sec.secretKey, sec.uri, sec.uploadId);
    throw error;
  }
}

// Upload multipart cifrado de um buffer inteiro (arquivos medios que ja
// estao em memoria, ex: e-mails). Resultado byte-a-byte identico ao
// encryptData (iv 16 bytes || ciphertext, cadeia CBC preservada).
export async function s3UploadEncryptedMultipart(endpoint, region, bucket, accessKey, secretKey, objectKey, plaintext, password, secondary = null) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest('SHA-256', encoder.encode(password));
  const cryptoKey = await crypto.subtle.importKey('raw', keyHash, { name: 'AES-CBC' }, false, ['encrypt']);
  const fileIv = crypto.getRandomValues(new Uint8Array(16));
  const total = plaintext.byteLength;

  async function* parts() {
    let chainIv = fileIv;
    let partNumber = 0;
    for (let offset = 0; offset < total; offset += MULTIPART_CHUNK_BYTES) {
      partNumber++;
      const isLast = offset + MULTIPART_CHUNK_BYTES >= total;
      const len = isLast ? total - offset : MULTIPART_CHUNK_BYTES;
      let ciphertext = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: chainIv }, cryptoKey, plaintext.slice(offset, offset + len));
      if (!isLast) {
        // WebCrypto sempre adiciona padding; nos blocos intermediarios ele e
        // descartado para manter a cadeia CBC identica ao encryptData
        ciphertext = ciphertext.slice(0, len);
        chainIv = new Uint8Array(ciphertext.slice(len - 16, len));
      }
      yield partNumber === 1 ? concatBytes(fileIv, new Uint8Array(ciphertext)) : ciphertext;
    }
  }

  return await s3MultipartUploadParts(endpoint, region, bucket, accessKey, secretKey, objectKey, parts(), secondary);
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

// ============================================================
// Primitivas multipart S3 expostas para uploads RETOMAVEIS:
// o estado (uploadId, ETags, próximo offset) vive na entidade
// SaaSLargeTransfer e sobrevive entre execuções da função
// ============================================================
export async function s3MultipartInitiate(endpoint, region, bucket, accessKey, secretKey, objectKey) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  return await s3InitiateMultipart(epHost, region, bucket, accessKey, secretKey, `/${bucket}/${encodeS3Path(objectKey)}`);
}

export async function s3PartUpload(endpoint, region, bucket, accessKey, secretKey, objectKey, uploadId, partNumber, partData) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  return await s3UploadPart(epHost, region, bucket, accessKey, secretKey, `/${bucket}/${encodeS3Path(objectKey)}`, uploadId, partNumber, partData);
}

export async function s3MultipartComplete(endpoint, region, bucket, accessKey, secretKey, objectKey, uploadId, etags) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  await s3CompleteMultipart(epHost, region, bucket, accessKey, secretKey, `/${bucket}/${encodeS3Path(objectKey)}`, uploadId, etags);
}

export async function s3MultipartAbort(endpoint, region, bucket, accessKey, secretKey, objectKey, uploadId) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  await s3AbortMultipart(epHost, region, bucket, accessKey, secretKey, `/${bucket}/${encodeS3Path(objectKey)}`, uploadId);
}

// ============================================================
// Listagem paginada e DELETE — usados pela retencao de copias SaaS
// ============================================================
function decodeXmlEntities(s) {
  return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

function buildListQuery(params) {
  return Object.keys(params).sort()
    .map(k => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join('&');
}

// Lista todas as chaves sob um prefixo (paginando via continuation-token)
export async function s3ListKeys(endpoint, region, bucket, accessKey, secretKey, prefix, maxKeys = 1000, maxItems = Number.POSITIVE_INFINITY) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  const keys = [];
  let token = '';
  for (;;) {
    const params = { 'list-type': '2', 'max-keys': String(maxKeys), prefix: prefix || '' };
    if (token) params['continuation-token'] = token;
    const canonicalQuery = buildListQuery(params);
    const { headers } = await signRequest('GET', epHost, bucket, `/${bucket}`, canonicalQuery, EMPTY_PAYLOAD_HASH, accessKey, secretKey, region);
    const resp = await fetch(`https://${epHost}/${bucket}?${canonicalQuery}`, { method: 'GET', headers });
    if (!resp.ok) throw new Error(`S3 ListKeys falhou: ${resp.status}`);
    const xml = await resp.text();
    const keyRegex = /<Key>([^<]+)<\/Key>/g;
    let m;
    while ((m = keyRegex.exec(xml)) !== null) keys.push(decodeXmlEntities(m[1]));
    if (keys.length >= maxItems) return keys.slice(0, maxItems);
    const tokMatch = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/);
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml)) break;
    if (!tokMatch || tokMatch[1] === token) throw new Error('Lista S3 incompleta; operacao interrompida');
    token = tokMatch[1];
  }
  return keys;
}

// Lista as "pastas" (common prefixes) de primeiro nivel sob um prefixo
export async function s3ListCommonPrefixes(endpoint, region, bucket, accessKey, secretKey, prefix) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  const prefixes = [];
  let token = '';
  for (;;) {
    const params = { 'list-type': '2', 'max-keys': '1000', delimiter: '/', prefix: prefix || '' };
    if (token) params['continuation-token'] = token;
    const canonicalQuery = buildListQuery(params);
    const { headers } = await signRequest('GET', epHost, bucket, `/${bucket}`, canonicalQuery, EMPTY_PAYLOAD_HASH, accessKey, secretKey, region);
    const resp = await fetch(`https://${epHost}/${bucket}?${canonicalQuery}`, { method: 'GET', headers });
    if (!resp.ok) throw new Error(`S3 ListCommonPrefixes falhou: ${resp.status}`);
    const xml = await resp.text();
    const cpRegex = /<CommonPrefixes><Prefix>([^<]+)<\/Prefix>/g;
    let m;
    while ((m = cpRegex.exec(xml)) !== null) prefixes.push(decodeXmlEntities(m[1]));
    const tokMatch = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/);
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml)) break;
    if (!tokMatch || tokMatch[1] === token) throw new Error('Lista S3 incompleta; operacao interrompida');
    token = tokMatch[1];
  }
  return prefixes;
}

// Lista chaves + tamanhos sob um prefixo (paginado via continuation-token)
// — usado pelo restore SaaS para exibir os arquivos de cada copia por data
export async function s3ListKeysWithSizes(endpoint, region, bucket, accessKey, secretKey, prefix, maxKeys = 1000) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  const items = [];
  let token = '';
  for (;;) {
    const params = { 'list-type': '2', 'max-keys': String(maxKeys), prefix: prefix || '' };
    if (token) params['continuation-token'] = token;
    const canonicalQuery = buildListQuery(params);
    const { headers } = await signRequest('GET', epHost, bucket, `/${bucket}`, canonicalQuery, EMPTY_PAYLOAD_HASH, accessKey, secretKey, region);
    const resp = await fetch(`https://${epHost}/${bucket}?${canonicalQuery}`, { method: 'GET', headers });
    if (!resp.ok) throw new Error(`S3 ListKeys falhou: ${resp.status}`);
    const xml = await resp.text();
    const blockRegex = /<Contents>([\s\S]*?)<\/Contents>/g;
    let m;
    while ((m = blockRegex.exec(xml)) !== null) {
      const keyM = m[1].match(/<Key>([^<]+)<\/Key>/);
      const sizeM = m[1].match(/<Size>(\d+)<\/Size>/);
      const modified = m[1].match(/<LastModified>([^<]+)<\/LastModified>/);
      if (keyM) items.push({ key: decodeXmlEntities(keyM[1]), size: sizeM ? parseInt(sizeM[1], 10) : 0, last_modified: modified?.[1] || '' });
    }
    const tokMatch = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/);
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml)) break;
    if (!tokMatch || tokMatch[1] === token) throw new Error('Lista S3 incompleta; operacao interrompida');
    token = tokMatch[1];
  }
  return items;
}

// Calcula o total de bytes usados no bucket sob um prefixo (ListObjectsV2),
// somando o tamanho de cada objeto — usado para exibir o uso real do storage
export async function s3BucketUsageBytes(endpoint, region, bucket, accessKey, secretKey, prefix) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  let total = 0;
  let token = '';
  for (;;) {
    const params = { 'list-type': '2', 'max-keys': '1000' };
    if (prefix) params['prefix'] = prefix;
    if (token) params['continuation-token'] = token;
    const canonicalQuery = buildListQuery(params);
    const { headers } = await signRequest('GET', epHost, bucket, `/${bucket}`, canonicalQuery, EMPTY_PAYLOAD_HASH, accessKey, secretKey, region);
    const resp = await fetch(`https://${epHost}/${bucket}?${canonicalQuery}`, { method: 'GET', headers });
    if (!resp.ok) throw new Error(`S3 ListObjects falhou: ${resp.status}`);
    const xml = await resp.text();
    let m;
    const sizeRegex = /<Size>(\d+)<\/Size>/g;
    while ((m = sizeRegex.exec(xml)) !== null) total += parseInt(m[1], 10);
    const tokMatch = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/);
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml)) break;
    if (!tokMatch || tokMatch[1] === token) throw new Error('Lista S3 incompleta; operacao interrompida');
    token = tokMatch[1];
  }
  return total;
}

// Lista todas as versões e delete markers sob um prefixo. Em buckets Wasabi
// com versionamento, DELETE sem versionId cria apenas um marcador e o conteúdo
// continua ocupando espaço; por isso a exclusão definitiva usa esta listagem.
export async function s3ListObjectVersions(endpoint, region, bucket, accessKey, secretKey, prefix, maxItems = Number.POSITIVE_INFINITY) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  const versions = [];
  let keyMarker = '';
  let versionIdMarker = '';
  for (;;) {
    const pageSize = Math.max(1, Math.min(1000, Number.isFinite(maxItems) ? maxItems - versions.length : 1000));
    const params = { 'max-keys': String(pageSize), prefix: prefix || '', versions: '' };
    if (keyMarker) params['key-marker'] = keyMarker;
    if (versionIdMarker) params['version-id-marker'] = versionIdMarker;
    const canonicalQuery = buildListQuery(params);
    const { headers } = await signRequest('GET', epHost, bucket, `/${bucket}`, canonicalQuery, EMPTY_PAYLOAD_HASH, accessKey, secretKey, region);
    const resp = await fetch(`https://${epHost}/${bucket}?${canonicalQuery}`, { method: 'GET', headers, signal: AbortSignal.timeout(30000) });
    if (!resp.ok) throw new Error(`S3 ListObjectVersions falhou: ${resp.status}`);
    const xml = await resp.text();
    const blockRegex = /<(Version|DeleteMarker)>([\s\S]*?)<\/\1>/g;
    let match;
    while ((match = blockRegex.exec(xml)) !== null) {
      const key = match[2].match(/<Key>([^<]+)<\/Key>/)?.[1];
      const versionId = match[2].match(/<VersionId>([^<]+)<\/VersionId>/)?.[1];
      if (key) versions.push({ key: decodeXmlEntities(key), version_id: versionId ? decodeXmlEntities(versionId) : null });
    }
    if (versions.length >= maxItems) return versions.slice(0, maxItems);
    const nextKey = xml.match(/<NextKeyMarker>([^<]+)<\/NextKeyMarker>/)?.[1];
    const nextVersion = xml.match(/<NextVersionIdMarker>([^<]+)<\/NextVersionIdMarker>/)?.[1];
    if (!/<IsTruncated>true<\/IsTruncated>/.test(xml) || !nextKey) break;
    keyMarker = decodeXmlEntities(nextKey);
    versionIdMarker = nextVersion ? decodeXmlEntities(nextVersion) : '';
  }
  return versions;
}

// DELETE Object (ou uma versão específica).
export async function s3DeleteObject(endpoint, region, bucket, accessKey, secretKey, objectKey, versionId = null) {
  const epHost = assertPublicEndpoint(endpoint);
  if (!bucket) throw new Error('Bucket obrigatorio para S3');
  const canonicalUri = `/${bucket}/${encodeS3Path(objectKey)}`;
  const canonicalQuery = versionId ? `versionId=${encodeURIComponent(versionId)}` : '';
  const { headers } = await signRequest('DELETE', epHost, bucket, canonicalUri, canonicalQuery, EMPTY_PAYLOAD_HASH, accessKey, secretKey, region);
  const url = `https://${epHost}${canonicalUri}${canonicalQuery ? '?' + canonicalQuery : ''}`;
  const resp = await fetch(url, { method: 'DELETE', headers, signal: AbortSignal.timeout(30000) });
  // Consome o corpo para que o runtime encerre a conexão antes de responder;
  // sem isso o Base44 reporta requisições S3 ainda em voo e pode descartar a resposta.
  const responseBody = await resp.text().catch(() => '');
  if (resp.status >= 200 && resp.status < 300) return true;
  throw new Error(`S3 DELETE ${resp.status}${responseBody ? `: ${responseBody.slice(0, 160)}` : ''}`);
}

// ============================================================
// Compressao gzip (CompressionStream nativo do runtime) — usada
// antes do upload de conteudo textual gerado pelo backup SaaS
// (.eml do Exchange, .json do Teams). Reduz ~70% do trafego.
// A leitura (verificacao de integridade / scan ransomware)
// descomprime com gunzipData antes de analisar o conteudo.
// ============================================================
export async function gzipCompress(data) {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();
}

export async function gunzipData(data) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();
}