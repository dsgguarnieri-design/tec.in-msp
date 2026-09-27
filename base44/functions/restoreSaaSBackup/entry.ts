import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { s3ListCommonPrefixes, s3ListKeys, s3ListKeysWithSizes, s3DownloadRange, s3Download, decryptData, gunzipData } from "../../shared/s3Crypto.ts";
import { restoreRange, decodeRestoreRange } from "../../shared/saasRestoreChunks.ts";
import { loadManifest, saveManifest, manifestDir, safeSegment } from "../../shared/saasUpload.ts";
import { getM365Token, graphGet, graphGetAll, graphGetDelta } from "../../shared/m365Graph.ts";

// Restore de backups SaaS (OneDrive, Exchange, SharePoint, Teams):
// copias por data E HORARIO da execucao, listagem completa da estrutura de
// pastas (o cliente monta a arvore) com a DATA ORIGINAL de cada arquivo
// (modificacao/recebimento — nunca a data do backup) e download do arquivo
// original descriptografado.
// Fontes com criptografia exigem a senha de descriptografia em TODA acao.
const MAX_RESTORE_BYTES = 25 * 1024 * 1024; // limite por arquivo no restore via painel
const MAX_LIST_KEYS = 20000;                // chaves retornadas por copia (seguranca de payload)
const LATEST_MANIFEST_COPY_ID = '__manifest_latest__'; // compatibilidade com backups anteriores ao catálogo de snapshots

function bytesToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

// Porta de seguranca: sem a senha de descriptografia correta nenhuma acao
// de restore e executada (listar ou baixar)
function checkPassword(source, password) {
  if (!source.encryption_enabled) return;
  if (!password || password !== source.encryption_password) {
    throw new Error('Senha de descriptografia incorreta');
  }
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: 'Nao autorizado' }, { status: 401 });
    if (user.role !== 'admin') {
      return Response.json({ success: false, error: 'Apenas administradores podem restaurar backups' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const sourceId = body?.source_id;
    const action = body?.action;
    if (!sourceId || !action) {
      return Response.json({ success: false, error: 'source_id e action obrigatorios' }, { status: 200 });
    }

    const source = await base44.asServiceRole.entities.SaaSSource.get(sourceId).catch(() => null);
    if (!source) return Response.json({ success: false, error: 'Fonte SaaS nao encontrada' }, { status: 200 });
    const storage = await base44.asServiceRole.entities.StorageConnection.get(source.destination_storage_id).catch(() => null);
    if (!storage || storage.storage_type !== 's3_compatible') {
      return Response.json({ success: false, error: 'Storage de destino invalido para restore' }, { status: 200 });
    }

    // Diagnóstico administrativo somente de metadados. Não retorna assunto,
    // remetente nem conteúdo: compara a contagem direta informada pelo Graph
    // com os diretórios lógicos do manifesto mais recente.
    if (action === 'diagnose_exchange') {
      if (source.provider !== 'exchange_mail') {
        return Response.json({ success: false, error: 'Diagnóstico disponível apenas para Exchange' }, { status: 200 });
      }
      const clientId = Deno.env.get('M365_CLIENT_ID');
      const clientSecret = Deno.env.get('M365_CLIENT_SECRET');
      if (!clientId || !clientSecret || !source.tenant_id) {
        return Response.json({ success: false, error: 'Credenciais M365 indisponíveis' }, { status: 200 });
      }
      const token = await getM365Token(source.tenant_id, clientId, clientSecret);
      const selections = Array.isArray(source.mailbox_selection)
        ? source.mailbox_selection.filter(s => s?.user_id)
        : [];
      const mailboxes = [];
      for (const sel of selections.slice(0, 20)) {
        const inbox = await graphGet(token,
          `/users/${sel.user_id}/mailFolders/inbox?$select=id,displayName,totalItemCount,unreadItemCount,childFolderCount,parentFolderId`)
          .catch(error => ({ error: error.message }));
        let listed_message_count = null;
        let listed_message_error = null;
        if (inbox?.id) {
          try {
            const listed = await graphGetAll(token,
              `/users/${sel.user_id}/mailFolders/${inbox.id}/messages?$top=100&$select=id`,
              500);
            listed_message_count = listed.length;
          } catch (error) {
            listed_message_error = error.message;
          }
        }
        mailboxes.push({
          user_id: sel.user_id,
          email: sel.user_email || '',
          inbox,
          listed_message_count,
          listed_message_error
        });
      }

      const manifest = await loadManifest(storage, source, 'manifest-latest').catch(() => null);
      const sourceRoot = `saas/${source.provider}/${source.tenant_id}/`;
      const pathCounts = new Map();
      for (const entry of Object.values(manifest?.files || {})) {
        const logical = String(entry?.logical_key || '');
        let relative = logical.startsWith(sourceRoot) ? logical.slice(sourceRoot.length) : logical;
        const segments = relative.split('/').filter(Boolean);
        if (/^\d{4}-\d{2}-\d{2}$/.test(segments[0] || '')) segments.shift();
        const mailbox = segments.shift() || '';
        segments.pop();
        const folder = segments.join('/');
        const key = `${mailbox}/${folder}`;
        pathCounts.set(key, (pathCounts.get(key) || 0) + 1);
      }
      const manifest_paths = [...pathCounts.entries()]
        .map(([path, count]) => ({ path, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 200);
      return Response.json({
        success: true,
        manifest_count: Object.keys(manifest?.files || {}).length,
        mailboxes,
        manifest_paths
      }, { status: 200 });
    }

    try {
      checkPassword(source, body?.password);
    } catch (e) {
      return Response.json({ success: false, error: e.message }, { status: 200 });
    }

    const s3 = { endpoint: storage.endpoint, region: storage.region, bucket: storage.bucket, ak: storage.access_key_id, sk: storage.secret_access_key };
    // Raiz das copias desta fonte no bucket — todo restore fica restrito a ela
    const root = `saas/${source.provider}/${source.tenant_id}/`;

    if (action === 'dates') {
      // Snapshots v2: somente pontos completos e com arquivos aparecem. Versões
      // anteriores listavam qualquer JSON pelo nome, inclusive tentativas vazias.
      const snapshotPrefix = `${manifestDir(source)}/snapshots/${safeSegment(source.id)}/`;
      const snapshotKeys = await s3ListKeys(s3.endpoint, s3.region, s3.bucket, s3.ak, s3.sk, snapshotPrefix).catch(() => []);
      const snapshotIds = [...new Set(snapshotKeys.map(key =>
        key.slice(snapshotPrefix.length).replace(/\.json(?:\.enc)?$/, '')).filter(Boolean))];
      const index = await loadManifest(storage, source, `snapshot-index/${safeSegment(source.id)}`).catch(() => null);
      let snapshots = [];
      const indexedIds = new Set();
      if (Array.isArray(index?.points)) {
        // O catálogo só é gravado depois do manifesto imutável. Portanto, seus
        // pontos completos são a fonte principal e não dependem da consistência
        // imediata do ListObjects do provedor S3.
        snapshots = index.points.filter(p => p?.id && p?.complete && Number(p.file_count || 0) > 0)
          .map(p => {
            indexedIds.add(p.id);
            return { id:p.id, date:p.id, created_at:p.created_at, last_started_at:p.created_at, snapshot:true };
          });
      }

      // Recuperação automática: se o manifesto foi gravado e a atualização do
      // índice falhou/interrompeu, valida os snapshots órfãos e os torna
      // visíveis. Isso também migra cópias criadas antes do catálogo v2.
      const orphanIds = snapshotIds.filter(id => !indexedIds.has(id)).slice(-200);
      for (let offset = 0; offset < orphanIds.length; offset += 10) {
        const batch = orphanIds.slice(offset, offset + 10);
        const loaded = await Promise.all(batch.map(async id => ({
          id,
          manifest: await loadManifest(storage, source, `snapshots/${safeSegment(source.id)}/${id}`).catch(() => null)
        })));
        for (const {id, manifest} of loaded) {
          if (!manifest?.complete || manifest.source_id !== source.id || Object.keys(manifest.files || {}).length === 0) continue;
          const epoch = Number(id.split('-')[0]);
          const createdAt = manifest.created_at || (Number.isFinite(epoch) && epoch > 0 ? new Date(epoch).toISOString() : null);
          if (createdAt) snapshots.push({ id, date:id, created_at:createdAt, last_started_at:createdAt, snapshot:true });
        }
      }
      snapshots.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

      // Compatibilidade somente leitura com as cópias legadas por pasta/dia.
      const prefixes = await s3ListCommonPrefixes(s3.endpoint, s3.region, s3.bucket, s3.ak, s3.sk, root);
      const dateFolders = prefixes
        .map(p => p.slice(root.length).replace(/\/$/, ''))
        .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort()
        .reverse();
      const histories = await base44.entities.BackupHistory
        .filter({ backup_job_id: source.id }, '-started_at', 50).catch(() => []);
      const lastByDate = new Map();
      for (const h of histories || []) {
        if (!h.started_at) continue;
        const day = String(h.started_at).slice(0, 10);
        if (!lastByDate.has(day)) lastByDate.set(day, h.started_at);
      }
      // A arquitetura v2 ainda pode deixar marcadores de pastas vazias sob o
      // prefixo diário legado. Quando existe snapshot completo no mesmo dia,
      // esse prefixo não é uma segunda cópia e não deve aparecer no restore.
      const snapshotDays = new Set(snapshots
        .map(s => String(s.created_at || '').slice(0, 10))
        .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)));
      const legacyDates = dateFolders
        .filter(d => !snapshotDays.has(d))
        .map(d => ({ id: d, date: d, last_started_at: lastByDate.get(d) || null, legacy: true }));
      const dates = [...snapshots, ...legacyDates].sort((a, b) =>
        String(b.created_at || b.last_started_at || b.date).localeCompare(String(a.created_at || a.last_started_at || a.date)));

      // Compatibilidade com backups concluídos antes da criação do catálogo de
      // snapshots: se não há cópia indexada nem pasta diária visível, mas o
      // manifesto latest contém arquivos, ele próprio é um ponto restaurável.
      // Isso recupera imediatamente fontes antigas (principalmente SharePoint)
      // sem executar ou duplicar um novo backup.
      if (dates.length === 0) {
        const latest = await loadManifest(storage, source, 'manifest-latest').catch(() => null);
        const latestCount = Object.keys(latest?.files || {}).length;
        if (latestCount > 0) {
          const createdAt = latest.updated_at || latest.created_at || source.last_backup_at || null;
          dates.push({
            id: LATEST_MANIFEST_COPY_ID,
            date: LATEST_MANIFEST_COPY_ID,
            created_at: createdAt,
            last_started_at: createdAt,
            file_count: latestCount,
            manifest_fallback: true
          });
        }
      }
      return Response.json({ success: true, dates, snapshot_mode: snapshots.length > 0 }, { status: 200 });
    }

    if (action === 'files') {
      const copyId = String(body?.copy_id || body?.date || '');
      if (!copyId) return Response.json({ success: false, error: 'Cópia obrigatória' }, { status: 200 });

      // Snapshot v2: monta uma árvore virtual completa usando logical_key,
      // enquanto object_key aponta para o objeto físico deduplicado. O ID
      // reservado abre o manifesto latest para backups legados sem snapshot.
      if (!/^\d{4}-\d{2}-\d{2}$/.test(copyId)) {
        if (!/^[a-zA-Z0-9._-]{1,180}$/.test(copyId)) throw new Error('Identificador de cópia inválido');
        const isLatestFallback = copyId === LATEST_MANIFEST_COPY_ID;
        const snapshotName = isLatestFallback
          ? 'manifest-latest'
          : `snapshots/${safeSegment(source.id)}/${copyId}`;
        const snapshot = await loadManifest(storage, source, snapshotName).catch(() => null);
        const validSnapshot = isLatestFallback
          ? !!snapshot?.files && Object.keys(snapshot.files).length > 0
          : !!snapshot?.complete && snapshot.source_id === source.id && !!snapshot.files;
        if (!validSnapshot) {
          return Response.json({ success: false, error: 'Ponto de restauração não encontrado ou incompleto' }, { status: 200 });
        }
        const virtualRoot = `${root}${copyId}/`;
        const encryptedSuffix = source.encryption_enabled ? '.enc' : '';
        const entries = Object.values(snapshot.files || {});
        const files = entries.map((entry, index) => {
          if (!entry?.key) return null;
          const logical = String(entry.logical_key || entry.key);
          let relative = logical.startsWith(root) ? logical.slice(root.length) : logical.split('/').pop();
          const segments = String(relative || '').split('/').filter(Boolean);
          if (/^\d{4}-\d{2}-\d{2}$/.test(segments[0] || '')) segments.shift();
          if (!segments.length) segments.push(`arquivo-${index + 1}`);
          return {
            key: virtualRoot + segments.join('/'),
            object_key: String(entry.key) + encryptedSuffix,
            size: Number(entry.size || 0),
            date: entry.mtime || entry.etag || null
          };
        }).filter(Boolean).slice(0, MAX_LIST_KEYS);
        return Response.json({
          success: true,
          total: entries.length,
          files,
          snapshot_id: copyId,
          created_at: snapshot.created_at,
          truncated: entries.length > MAX_LIST_KEYS
        }, { status: 200 });
      }

      // Compatibilidade com o layout legado por data.
      const date = copyId;
      const prefix = root + date + '/';
      const all = await s3ListKeysWithSizes(s3.endpoint, s3.region, s3.bucket, s3.ak, s3.sk, prefix);
      const manifest = await loadManifest(storage, source, 'manifest-latest').catch(() => null);
      const dateByKey = new Map();
      for (const e of Object.values(manifest?.files || {})) {
        if (e?.key) dateByKey.set(e.key, e.mtime || e.etag || null);
      }
      const files = all
        .filter(f => {
          const name = f.key.split('/').pop();
          return !f.key.includes('/_manifests/') && !f.key.endsWith('/') &&
            !(name === '.enc' && f.size <= 64);
        })
        .map(f => ({
          key: f.key,
          object_key: f.key,
          size: f.size,
          date: dateByKey.get(f.key.replace(/\.enc$/, '')) || null
        }))
        .slice(0, MAX_LIST_KEYS);
      return Response.json({
        success: true,
        total: files.length,
        files,
        legacy: true,
        truncated: all.length > MAX_LIST_KEYS
      }, { status: 200 });
    }

    if (action === 'backfill') {
      // Retroativo das datas originais: itens copiados por versoes antigas nao
      // tem lastModifiedDateTime no manifesto — reenumera os metadados no
      // Graph e grava a data original de cada item ja backupeado
      const clientId = Deno.env.get('M365_CLIENT_ID');
      const clientSecret = Deno.env.get('M365_CLIENT_SECRET');
      const isDriveProvider = source.provider === 'onedrive' || source.provider === 'sharepoint';
      if (!clientId || !clientSecret || !source.tenant_id || !isDriveProvider) {
        return Response.json({ success: true, updated: 0 }, { status: 200 });
      }
      let secondaryStorage = null;
      if (source.dr_replication_enabled && source.secondary_storage_connection_id) {
        secondaryStorage = await base44.asServiceRole.entities.StorageConnection
          .get(source.secondary_storage_connection_id).catch(() => null);
      }
      const token = await getM365Token(source.tenant_id, clientId, clientSecret);
      const m = (await loadManifest(storage, source, 'manifest-latest').catch(() => null)) ||
        { version: 1, files: {} };

      const mtimeByKey = new Map();
      const scanDrive = async (driveId) => {
        try {
          const delta = await graphGetDelta(token,
            `/drives/${driveId}/root/delta?$select=id,lastModifiedDateTime&$top=200`);
          for (const it of delta.items || []) {
            if (it.lastModifiedDateTime) mtimeByKey.set(`${driveId}/${it.id}`, it.lastModifiedDateTime);
          }
        } catch (_e) { /* drive inacessivel: mantem as datas existentes */ }
      };
      if (source.provider === 'onedrive') {
        const users = await graphGetAll(token, '/users?$select=id&$top=100');
        for (const u of users.slice(0, 200)) {
          const drive = await graphGet(token, `/users/${u.id}/drive?$select=id`).catch(() => null);
          if (drive?.id) await scanDrive(drive.id);
        }
      } else {
        const sites = await graphGetAll(token, '/sites?$select=id&$top=100');
        for (const site of sites.slice(0, 100)) {
          const drives = await graphGetAll(token, `/sites/${site.id}/drives?$select=id`).catch(() => []);
          for (const d of drives) await scanDrive(d.id);
        }
      }

      const files = { ...(m.files || {}) };
      let updated = 0;
      for (const [mk, e] of Object.entries(files)) {
        if (!e || e.mtime) continue;
        const mt = mtimeByKey.get(mk);
        if (mt) { files[mk] = { ...e, mtime: mt }; updated++; }
      }
      if (updated > 0) {
        await saveManifest(storage, source, secondaryStorage, 'manifest-latest', {
          ...m, files, updated_at: new Date().toISOString()
        });
      }
      return Response.json({ success: true, updated }, { status: 200 });
    }

    if (action === 'download_chunk') {
      const key = String(body.object_key || '');
      if (!key.startsWith(root) || key.includes('/_manifests/') || key.includes('..')) throw new Error('Caminho de restauração inválido');
      const encrypted = key.endsWith('.enc');
      if (encrypted && (!source.encryption_enabled || !source.encryption_password)) throw new Error('Senha de criptografia indisponível');
      const offset = body.offset ?? 0;
      const range = restoreRange(offset,encrypted);
      if (offset > 0 && (typeof body.etag !== 'string' || !body.etag)) throw new Error('Versão do objeto obrigatória');
      const fileName = key.split('/').pop().replace(/\.enc$/,'').replace(/\.gz$/,'');
      if (offset === 0) {
        const objects = await s3ListKeysWithSizes(s3.endpoint,s3.region,s3.bucket,s3.ak,s3.sk,key);
        const meta = objects.find(f=>f.key===key);
        if (!meta) throw new Error('Arquivo não encontrado');
        if (meta.size === 0 && !encrypted) return Response.json({success:true,file_name:fileName,content_base64:'',next_offset:0,eof:true,total:0,compressed:false});
        await base44.asServiceRole.entities.AuditLog.create({
          action:'saas_restore_download_started',entity_type:'SaaSSource',entity_id:source.id,client_id:source.client_id,
          description:'Início de download em blocos do backup SaaS',user_email:user.email,user_role:user.role,
          metadata:{object_key:key,size_bytes:meta.size}
        });
      }
      const part = await s3DownloadRange(s3.endpoint,s3.region,s3.bucket,s3.ak,s3.sk,key,range.start,range.end,body.etag);
      const decoded = decodeRestoreRange(part.bytes,{offset,total:part.total,encrypted,password:source.encryption_password});
      return Response.json({
        success:true,file_name:fileName,content_base64:bytesToBase64(decoded.bytes),
        next_offset:decoded.next_offset,eof:decoded.eof,total:part.total,etag:part.etag,
        compressed:key.replace(/\.enc$/,'').endsWith('.gz')
      });
    }

    if (action === 'download') {
      const key = String(body?.object_key || '');
      if (!key.startsWith(root) || key.includes('/_manifests/') || key.includes('..')) {
        return Response.json({ success: false, error: 'Caminho de restauracao invalido' }, { status: 200 });
      }
      const [meta] = (await s3ListKeysWithSizes(s3.endpoint, s3.region, s3.bucket, s3.ak, s3.sk, key))
        .filter(f => f.key === key);
      if (!meta) return Response.json({ success: false, error: 'Arquivo nao encontrado no backup' }, { status: 200 });
      if (meta.size > MAX_RESTORE_BYTES) {
        return Response.json({
          success: false,
          error: `Arquivo de ${(meta.size / 1048576).toFixed(1)} MB excede o limite de 25 MB para restauração pelo painel`
        }, { status: 200 });
      }

      let data = await s3Download(s3.endpoint, s3.region, s3.bucket, s3.ak, s3.sk, key);
      // Remove sufixos de armazenamento: .enc (AES-256) e .gz (gzip)
      let fileName = key.split('/').pop();
      if (fileName.endsWith('.enc')) {
        if (!source.encryption_enabled || !source.encryption_password) {
          throw new Error('Arquivo cifrado sem senha de criptografia configurada na fonte');
        }
        data = await decryptData(data, source.encryption_password);
        fileName = fileName.slice(0, -4);
      }
      if (fileName.endsWith('.gz')) {
        data = await gunzipData(data);
        fileName = fileName.slice(0, -3);
      }

      await base44.entities.AuditLog.create({
        action: 'saas_restore_download',
        entity_type: 'SaaSSource',
        entity_id: source.id,
        client_id: source.client_id,
        description: `Restore de arquivo do backup SaaS: ${fileName} (${source.display_name || source.provider})`,
        user_email: user.email,
        user_role: user.role,
        metadata: { object_key: key, size_bytes: meta.size }
      }).catch(() => {});

      return Response.json({
        success: true,
        file_name: fileName,
        content_base64: bytesToBase64(data)
      }, { status: 200 });
    }

    return Response.json({ success: false, error: 'Acao desconhecida' }, { status: 200 });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 200 });
  }
}

