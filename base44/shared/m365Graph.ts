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

  const resp = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params
  });

  const data = await resp.json();
  if (!data.access_token) {
    throw new Error(`Falha ao obter token M365: ${data.error_description || data.error || 'erro desconhecido'}`);
  }
  return data.access_token;
}

export async function graphFetch(accessToken, url) {
  const resp = await fetch(url, {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Graph API ${resp.status}: ${errText.slice(0, 200)}`);
  }
  const text = await resp.text();
  return text ? JSON.parse(text) : null;
}

export async function graphGet(accessToken, path) {
  return graphFetch(accessToken, `https://graph.microsoft.com/v1.0${path}`);
}

// Percorre todas as páginas (@odata.nextLink) de uma coleção Graph.
// Aceita caminho relativo (ex: '/users?...') ou URL completa.
export async function graphGetAll(accessToken, pathOrUrl, maxPages = 50) {
  const items = [];
  let next = pathOrUrl.startsWith('http')
    ? pathOrUrl
    : `https://graph.microsoft.com/v1.0${pathOrUrl}`;
  let pages = 0;
  while (next && pages < maxPages) {
    const resp = await graphFetch(accessToken, next);
    const value = resp?.value || [];
    items.push(...value);
    next = resp?.['@odata.nextLink'] || null;
    pages++;
  }
  return items;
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