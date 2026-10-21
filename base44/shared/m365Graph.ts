// ============================================================
// Helpers compartilhados: Microsoft Graph (token client-credentials
// + fetch paginado). Usados por dispatchSaaSBackup e listSaasFolders.
// ============================================================

export async function getM365Token(tenantId, clientId, clientSecret) {
  const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials'
  });

  // O endpoint de login responde ocasionalmente com erros transitórios de
  // infraestrutura (520 do CDN, texto puro "error code: 520") que não são
  // JSON. Sem retry/validação o parse quebrava a execução inteira do backup
  // antes de copiar qualquer item. 3 tentativas com backoff cobrem a falha.
  const ATTEMPTS = 3;
  let lastError = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt > 0) {
      await new Promise(r => setTimeout(r, 1500 * attempt));
    }
    const resp = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params
    }).catch(e => { lastError = e; return null; });
    if (!resp) continue;

    const text = await resp.text().catch(() => '');
    if (!resp.ok) {
      lastError = new Error(`Token M365 ${resp.status}: ${text.slice(0, 120) || 'sem corpo de resposta'}`);
      // Somente falhas transitórias justificam nova tentativa
      if (resp.status === 429 || resp.status >= 500) continue;
      throw lastError;
    }

    let data;
    try {
      data = JSON.parse(text);
    } catch (_e) {
      lastError = new Error(`Token M365: resposta não-JSON do endpoint de autenticação: ${text.slice(0, 120)}`);
      continue;
    }
    if (data.access_token) return data.access_token;
    lastError = new Error(`Falha ao obter token M365: ${data.error_description || data.error || 'erro desconhecido'}`);
    throw lastError;
  }
  throw lastError || new Error('Falha ao obter token M365: erro desconhecido');
}

export async function graphFetch(accessToken, url, extraHeaders = {}) {
  const headers = { 'Authorization': `Bearer ${accessToken}`, ...extraHeaders };
  let resp = await fetch(url, { headers });
  // falha transitória do Graph (401/429/5xx em pastas especiais, throttling,
  // erros de infraestrutura do CDN): uma nova tentativa antes de propagar
  if (resp.status === 401 || resp.status === 429 || resp.status >= 500) {
    await new Promise(r => setTimeout(r, 1500));
    resp = await fetch(url, { headers });
  }
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Graph API ${resp.status}: ${errText.slice(0, 200)}`);
  }
  const text = await resp.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (_e) {
    throw new Error(`Graph API ${resp.status}: resposta não-JSON: ${text.slice(0, 120)}`);
  }
}

export async function graphGet(accessToken, path, extraHeaders = {}) {
  return graphFetch(accessToken, `https://graph.microsoft.com/v1.0${path}`, extraHeaders);
}

// Percorre todas as páginas (@odata.nextLink) de uma coleção Graph.
// Aceita caminho relativo (ex: '/users?...') ou URL completa.
export async function graphGetAll(accessToken, pathOrUrl, maxPages = 50, extraHeaders = {}) {
  const items = [];
  let next = pathOrUrl.startsWith('http')
    ? pathOrUrl
    : `https://graph.microsoft.com/v1.0${pathOrUrl}`;
  let pages = 0;
  while (next && pages < maxPages) {
    const resp = await graphFetch(accessToken, next, extraHeaders);
    const value = resp?.value || [];
    items.push(...value);
    next = resp?.['@odata.nextLink'] || null;
    pages++;
  }
  if (next) {
    throw new Error(`Graph API: paginação excedeu ${maxPages} páginas; resultado parcial rejeitado`);
  }
  return items;
}

// Lê um lote paginado sem exigir a coleção inteira. O nextLink devolvido
// permite que backups extensos persistam um cursor e retomem exatamente da
// página pendente, sem reenumerar milhares de itens já processados.
export async function graphGetBatch(accessToken, pathOrUrl, maxPages = 10, extraHeaders = {}) {
  const items = [];
  let next = pathOrUrl.startsWith('http')
    ? pathOrUrl
    : `https://graph.microsoft.com/v1.0${pathOrUrl}`;
  let pages = 0;
  while (next && pages < maxPages) {
    const resp = await graphFetch(accessToken, next, extraHeaders);
    items.push(...(resp?.value || []));
    next = resp?.['@odata.nextLink'] || null;
    pages++;
  }
  return { items, nextLink: next, pages };
}

// Baixa o conteudo de um arquivo do Graph em partes (Range requests),
// liberando a memoria a cada parte — para arquivos grandes (GB).
// Yields { data: ArrayBuffer, start, end } por parte.
export async function* graphDownloadRanges(accessToken, contentUrl, totalBytes, chunkBytes) {
  let offset = 0;
  while (offset < totalBytes) {
    const end = Math.min(offset + chunkBytes - 1, totalBytes - 1);
    const resp = await fetch(contentUrl, {
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Range': `bytes=${offset}-${end}` }
    });
    if (!resp.ok) throw new Error(`Graph range download falhou (${resp.status}) no offset ${offset}`);
    const data = await resp.arrayBuffer();
    if (data.byteLength === 0) throw new Error(`Graph range download: 0 bytes no offset ${offset}`);
    // servidor ignorou o Range e devolveu o arquivo inteiro
    if (resp.status === 200) {
      yield { data, start: 0, end: data.byteLength - 1 };
      return;
    }
    yield { data, start: offset, end: offset + data.byteLength - 1 };
    offset += data.byteLength;
  }
}

// Baixa UM intervalo exato (Range request) de um arquivo do Graph.
// Usado por transferências retomáveis (continuar do próximo byte).
export async function graphDownloadRange(accessToken, contentUrl, startByte, endByte, totalBytes) {
  let resp = await fetch(contentUrl, {
    headers: { 'Authorization': `Bearer ${accessToken}`, 'Range': `bytes=${startByte}-${endByte}` }
  });
  // erro transitório do Graph (503/429): uma nova tentativa
  if (resp.status === 503 || resp.status === 429) {
    await new Promise(r => setTimeout(r, 2000));
    resp = await fetch(contentUrl, {
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Range': `bytes=${startByte}-${endByte}` }
    });
  }
  if (resp.status === 200) {
    // servidor ignorou o Range — só é seguro aceitar para arquivos pequenos;
    // para arquivos grandes o buffer inteiro estouraria a memória do worker
    const contentLength = Number(resp.headers.get('Content-Length') || 0);
    if ((totalBytes && totalBytes > 128 * 1024 * 1024) || contentLength > 128 * 1024 * 1024) {
      await resp.body?.cancel();
      throw new Error('Servidor Graph nao suportou Range para arquivo grande');
    }
    const data = await resp.arrayBuffer();
    return startByte > 0 ? data.slice(startByte, Math.min(endByte + 1, data.byteLength)) : data;
  }
  if (!resp.ok) throw new Error(`Graph range download falhou (${resp.status}) no offset ${startByte}`);
  const data = await resp.arrayBuffer();
  if (data.byteLength === 0) throw new Error(`Graph range download: 0 bytes no offset ${startByte}`);
  return data;
}

// Itera as paginas de uma consulta delta do Graph (itens de drive).
// O deltaLink retornado na ultima pagina deve ser persistido para a
// proxima execucao incremental enumerar APENAS as mudancas do tenant.
// Retorna { items, deltaLink } — deltaLink null se a paginacao nao
// terminou dentro do limite de paginas (nao persistir nesse caso).
export async function graphGetDelta(accessToken, pathOrUrl, maxPages = 500, extraHeaders = {}, onPage = null) {
  const items = [];
  let next = pathOrUrl.startsWith('http')
    ? pathOrUrl
    : `https://graph.microsoft.com/v1.0${pathOrUrl}`;
  let pages = 0;
  while (next && pages < maxPages) {
    const resp = await graphFetch(accessToken, next, extraHeaders);
    if (onPage) await onPage(resp?.value || [], pages);
    items.push(...(resp?.value || []));
    if (resp?.['@odata.deltaLink']) {
      return { items, deltaLink: resp['@odata.deltaLink'] };
    }
    next = resp?.['@odata.nextLink'] || null;
    pages++;
  }
  return { items, deltaLink: null };
}