import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { s3ValidateConnection } from "../../shared/s3Crypto.ts";

import { measureStorageUsage } from '../../shared/storageUsage.ts';
Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ success: false, error: 'Method not allowed' }, { status: 200 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') {
      return Response.json({ success: false, error: 'Ação de backup restrita a administradores' }, { status: user ? 403 : 401 });
    }
    const body = await req.json().catch(() => ({}));
    // Modo individual: testa uma conexao especifica (botao "Testar") e
    // calcula o uso real do bucket; sem connection_id = verificacao geral
    const onlyId = body?.connection_id || null;

    // Teste individual (botao "Testar"): busca apenas a conexao escolhida.
    // A listagem completa de conexoes + empresas consumia o limite de
    // requisicoes da plataforma e fazia o proprio teste falhar com 429
    // antes de sequer alcancar o provedor S3.
    let connections;
    let demoClientIds = null;
    if (onlyId) {
      const conn = await base44.asServiceRole.entities.StorageConnection.get(onlyId).catch(() => null);
      connections = conn ? [conn] : [];
    } else {
      connections = await base44.asServiceRole.entities.StorageConnection.list('-created_date', 500);
      const demoClients = await base44.asServiceRole.entities.Client.filter({ is_demo: true }, '-created_date', 500).catch(() => []);
      demoClientIds = new Set((demoClients || []).map((client) => client.id));
    }

    let checked = 0;
    let healthy = 0;
    let unhealthy = 0;
    const details = [];
    let singleUsedGb = null;
    let singleMeasurement = null;

    for (const conn of connections) {
      // Conexões e empresas de demonstração são apenas visuais e não participam do health check externo.
      if (conn?.is_demo === true || demoClientIds?.has(conn?.client_id)) continue;
      if (conn.status === 'disconnected') continue;
      if (conn.storage_type !== 's3_compatible' && conn.storage_type !== 'tecin_managed') continue;
      if (!conn.access_key_id || !conn.bucket) continue;

      checked++;
      let isHealthy = false;
      let validationError = '';
      try {
        await s3ValidateConnection(
          conn.endpoint || '',
          conn.region || '',
          conn.bucket || '',
          conn.access_key_id || '',
          conn.secret_access_key || ''
        );
        isHealthy = true;
      } catch (error) {
        validationError = String(error?.message || error || 'Bucket inacessível');
      }

      if (isHealthy) {
        healthy++;
        let measurement = null;
        try { measurement = await measureStorageUsage(base44.asServiceRole.entities, conn); }
        catch (_e) { /* Connectivity can succeed even if usage cannot be measured. */ }
        if (onlyId) singleUsedGb = measurement?.storage_used_gb ?? null;
        if (onlyId) singleMeasurement = measurement;
        // Atualizacao de metadados nao pode derrubar um teste que passou:
        // limite de requisicoes da plataforma e transitorio
        await base44.asServiceRole.entities.StorageConnection.update(conn.id, {
          status: 'connected', last_test_at: new Date().toISOString(),
          last_test_status: 'success', last_error: '',
        }).catch((updateError) => {
          if (!/rate limit|too many|429/i.test(String(updateError?.message || ''))) throw updateError;
        });
      } else {
        unhealthy++;
        const errMsg = validationError || `Storage inacessível em ${new Date().toISOString()}`;
        await base44.asServiceRole.entities.StorageConnection.update(conn.id, {
          status: 'error',
          last_test_at: new Date().toISOString(),
          last_test_status: 'failed',
          last_error: errMsg,
        }).catch(() => {});
        details.push({ connection_id: conn.id, display_name: conn.display_name, error: errMsg });
      }
    }

    // Modo individual: resposta direta para o botão "Testar"
    if (onlyId) {
      if (checked === 0) {
        return Response.json({
          success: false,
          error: 'Conexão inválida para teste: apenas storages S3-Compatible com chave de acesso podem ser verificados.'
        }, { status: 200 });
      }
      if (unhealthy > 0) {
        return Response.json({ success: false, error: details[0]?.error || 'Bucket inacessível — verifique as credenciais e o endpoint.' }, { status: 200 });
      }
      return Response.json({ success: true, checked, used_gb: singleUsedGb, measurement: singleMeasurement }, { status: 200 });
    }

    // Enviar alerta se houver storages com erro (apenas na verificação geral)
    if (unhealthy > 0) {
      try {
        const users = await base44.asServiceRole.entities.User.list('-created_date', 50);
        const adminEmails = users.filter(u => u.role === 'admin' && u.email).map(u => u.email);
        const subject = `[Sentix Vault] ${unhealthy} storage(s) com falha de conectividade`;
        const body = [
          `ALERTA: ${unhealthy} de ${checked} storage(s) verificadas estão inacessíveis.`,
          '',
          ...details.map(d => `• ${d.display_name}: ${d.error}`),
          '',
          'Acesse o painel para verificar as conexões de storage.',
        ].join('\n');
        for (const email of adminEmails) {
          await base44.asServiceRole.integrations.Core.SendEmail({ to: email, subject, body }).catch(() => null);
        }
      } catch (e) { /* não falhar por email */ }
    }

    return Response.json({ success: true, checked, healthy, unhealthy, details }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
});

async function sha256Hex(data: string): Promise<string> {
  const encoder = new TextEncoder();
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(data));
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, data);
  return new Uint8Array(sig);
}

function bufToHex(buf: Uint8Array): string {
  return Array.from(buf).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function s3HeadBucket(endpoint: string, region: string, bucket: string, accessKey: string, secretKey: string): Promise<boolean> {
  const service = 's3';
  const regionVal = region || 'us-east-1';
  const epHost = endpoint.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const dateStamp = amzDate.substring(0, 8);
  const payloadHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const canonicalUri = `/${bucket}`;
  const canonicalHeaders = `host:${epHost}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = `HEAD\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;

  const encoder = new TextEncoder();
  const crHash = await sha256Hex(canonicalRequest);
  const scope = `${dateStamp}/${regionVal}/${service}/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${crHash}`;

  const kDate = await hmacSha256(encoder.encode('AWS4' + secretKey), encoder.encode(dateStamp));
  const kRegion = await hmacSha256(kDate, encoder.encode(regionVal));
  const kService = await hmacSha256(kRegion, encoder.encode(service));
  const kSigning = await hmacSha256(kService, encoder.encode('aws4_request'));
  const signature = bufToHex(await hmacSha256(kSigning, encoder.encode(stringToSign)));

  const authHeader = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const url = `https://${epHost}/${bucket}`;

  const resp = await fetch(url, {
    method: 'HEAD',
    headers: {
      'Authorization': authHeader,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    },
  });
  // 200 = OK, 404 = bucket not found (but auth worked), 403 = auth failed
  return resp.status === 200 || resp.status === 404;
}