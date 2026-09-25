import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { s3ValidateConnection } from '../../shared/s3Crypto.ts';

const SOURCE_FIELDS = ['client_id','provider','tenant_id','admin_consent_email','display_name','destination_storage_id','secondary_storage_connection_id','dr_replication_enabled','encryption_enabled','encryption_password','retention_days','folder_selection','mailbox_selection'];
const STORAGE_FIELDS = ['client_id','asset_id','display_name','storage_type','provider_label','endpoint','region','bucket','access_key_id','secret_access_key','subfolder','storage_quota_gb','local_path','smb_path','smb_username','smb_password','cloud_access_token'];
const SECRETS = ['access_key_id','secret_access_key','smb_password','cloud_access_token','cloud_refresh_token','encryption_password'];
const pick = (data, fields) => Object.fromEntries(fields.filter(k => Object.prototype.hasOwnProperty.call(data, k)).map(k => [k, data[k]]));

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user || user.role !== 'admin') return Response.json({success:false,error:'Configuração restrita a administradores'}, {status:user ? 403 : 401});
    const body = await req.json();
    if (!['source','storage'].includes(body.kind)) throw new Error('Tipo de configuração inválido');
    const isSource = body.kind === 'source';
    const entity = isSource ? base44.asServiceRole.entities.SaaSSource : base44.asServiceRole.entities.StorageConnection;
    const current = body.id ? await entity.get(body.id) : null;
    const data = pick(body.data || {}, isSource ? SOURCE_FIELDS : STORAGE_FIELDS);
    for (const key of SECRETS) if (current && (data[key] === '' || data[key] == null)) delete data[key];
    const next = {...(current || {}), ...data};
    if (!next.client_id) throw new Error('Empresa obrigatória');
    await base44.asServiceRole.entities.Client.get(next.client_id);
    if (isSource) {
      if (!['onedrive','exchange_mail','sharepoint','teams'].includes(next.provider)) throw new Error('Provider não implementado no backup nativo');
      if (!/^(?:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|[a-z0-9][a-z0-9.-]*\.[a-z]{2,})$/i.test(String(next.tenant_id || ''))) throw new Error('Tenant inválido');
      const destination = await base44.asServiceRole.entities.StorageConnection.get(next.destination_storage_id);
      if (destination.client_id !== next.client_id || destination.storage_type !== 's3_compatible') throw new Error('Destino deve ser S3 e pertencer à empresa da fonte');
      if (next.dr_replication_enabled) {
        const secondary = await base44.asServiceRole.entities.StorageConnection.get(next.secondary_storage_connection_id);
        if (secondary.client_id !== next.client_id || secondary.storage_type !== 's3_compatible' || secondary.id === destination.id) throw new Error('Destino secundário inválido');
      }
      const retention = Number(next.retention_days);
      if (!Number.isInteger(retention) || retention < 0 || retention > 3650) throw new Error('Retenção deve ser entre 0 e 3650 dias (0 preserva as cópias)');
      if (next.encryption_enabled && !next.encryption_password) throw new Error('Senha de criptografia obrigatória');
      if (current) {
        const cryptoChanged = next.encryption_password !== current.encryption_password || next.encryption_enabled !== current.encryption_enabled;
        if (cryptoChanged && current.encryption_password && body.current_password !== current.encryption_password) throw new Error('Informe a senha atual');
        // Não invalidar cópias legadas: elas não possuem identificador de chave.
        if (cryptoChanged && (current.items_backed_up > 0 || current.last_backup_at || current.last_backup_status !== 'never' && current.last_backup_status)) throw new Error('A criptografia desta fonte possui histórico. Mantenha a chave atual; rotação exige migração e teste de recuperação das cópias antigas.');
        for (const k of ['client_id','provider','tenant_id','destination_storage_id']) if (next[k] !== current[k]) throw new Error('Crie outra fonte para alterar empresa, tenant, provider ou destino sem perder o histórico');
      } else {
        data.status = 'connected';
        data.connected_by = user.email;
      }
    } else {
      if (!next.display_name || !next.storage_type) throw new Error('Nome e tipo de storage obrigatórios');
      if (next.storage_type === 's3_compatible') {
        next.endpoint = String(next.endpoint || '').trim();
        next.region = String(next.region || '').trim();
        next.bucket = String(next.bucket || '').trim();
        next.access_key_id = String(next.access_key_id || '').trim();
        if (!next.bucket || !next.endpoint || !next.access_key_id || !next.secret_access_key) {
          throw new Error('Endpoint, bucket e credenciais S3 obrigatórios');
        }
        if (next.access_key_id.includes('@')) {
          throw new Error('Access Key ID inválida: informe a chave gerada pelo provedor S3, não o e-mail da conta');
        }
        await s3ValidateConnection(
          next.endpoint,
          next.region,
          next.bucket,
          next.access_key_id,
          next.secret_access_key
        );
        data.endpoint = next.endpoint;
        data.region = next.region;
        data.bucket = next.bucket;
        data.status = 'connected';
        data.last_test_at = new Date().toISOString();
        data.last_test_status = 'success';
        data.last_error = '';
      }
      if (current) {
        for (const k of ['client_id','storage_type','bucket','endpoint']) if (next[k] !== current[k]) throw new Error('Crie outra conexão para alterar empresa, tipo, endpoint ou bucket e preservar os backups existentes');
      } else {
        if (next.storage_type !== 's3_compatible') {
          data.status = next.storage_type === 'onedrive' ? 'disconnected' : 'connected';
        }
        data.connected_by = user.email;
      }
    }
    const saved = current ? await entity.update(current.id, data) : await entity.create(data);
    return Response.json({success:true,id:saved.id || current?.id});
  } catch (error) {
    // Falhas de validação pertencem ao fluxo normal do formulário. O SDK do
    // frontend substitui corpos HTTP 4xx por "Request failed with status code
    // 400", escondendo a causa real (chave, região, permissão etc.).
    return Response.json({success:false,error:String(error.message || error)}, {status:200});
  }
}

