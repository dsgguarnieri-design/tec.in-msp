import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { s3ListKeysWithSizes } from '../../shared/s3Crypto.ts';
import { inspectBackupSample, MAX_SAMPLE_BYTES } from '../../shared/backupSample.ts';

Deno.serve(async (req) => {
  try {
    if(req.method!=='POST')return Response.json({success:false,error:'Method not allowed'},{status:405});
    const base44=createClientFromRequest(req);
    const user=await base44.auth.me().catch(()=>null);
    if(!user || user.role!=='admin')return Response.json({success:false,error:'Ação restrita a administradores'},{status:user?403:401});
    const body=await req.json().catch(()=>({}));
    const e=base44.asServiceRole.entities;
    const sources=await e.SaaSSource.filter(body.source_id ? {id:body.source_id} : {dr_replication_enabled:true},'-created_date',50);
    const results=[];
    for(const source of sources) {
      const client=await e.Client.get(source.client_id).catch(()=>null);
      if(client?.is_demo===true)continue;
      try {
        if(!source.dr_replication_enabled || !source.secondary_storage_connection_id)throw new Error('Replicação DR não está configurada');
        const primary=await e.StorageConnection.get(source.destination_storage_id);
        const secondary=await e.StorageConnection.get(source.secondary_storage_connection_id);
        if(!primary || !secondary || secondary.id===primary.id || primary.client_id!==source.client_id || secondary.client_id!==source.client_id || primary.storage_type!=='s3_compatible' || secondary.storage_type!=='s3_compatible')throw new Error('Storages DR inválidos ou de outra empresa');
        if(primary.is_demo || secondary.is_demo)continue;
        const histories=await e.BackupHistory.filter({backup_job_id:source.id,status:'success'},'-completed_at',1);
        const prefix=histories[0]?.backup_file_path;
        const root=`saas/${source.provider}/${source.tenant_id}/`;
        if(!prefix || !prefix.startsWith(root) || prefix.includes('..'))throw new Error('Histórico de backup válido não encontrado');
        const list=storage=>s3ListKeysWithSizes(storage.endpoint,storage.region,storage.bucket,storage.access_key_id,storage.secret_access_key,prefix);
        const [a,b]=await Promise.all([list(primary),list(secondary)]);
        const files=a.filter(f=>!f.key.endsWith('/') && !f.key.includes('/_manifests/') && !f.key.endsWith('/.enc'));
        if(!files.length)throw new Error('Nenhum arquivo encontrado no backup');
        const replica=new Map(b.map(f=>[f.key,f.size]));
        const missing=files.filter(f=>!replica.has(f.key) || replica.get(f.key)!==f.size);
        if(missing.length)throw new Error(`${missing.length} objeto(s) ausente(s) ou com tamanho divergente na réplica`);
        const candidates=files.filter(f=>f.size>0 && f.size<=MAX_SAMPLE_BYTES);
        if(!candidates.length)throw new Error('Sem objeto elegível para a amostra de até 16 MB; teste integral ainda necessário');
        const sample=candidates[Math.floor(Math.random()*candidates.length)];
        const original=await inspectBackupSample(primary,source,sample.key);
        const restored=await inspectBackupSample(secondary,source,sample.key);
        if(original.stored_sha256!==restored.stored_sha256 || original.decoded_sha256!==restored.decoded_sha256)throw new Error('Amostra da réplica diverge do armazenamento principal');
        await e.SaaSSource.update(source.id,{last_dr_test_at:new Date().toISOString(),last_dr_test_status:'success'});
        await e.AuditLog.create({
          action:'dr_test_passed',entity_type:'SaaSSource',entity_id:source.id,client_id:source.client_id,
          description:'DR amostral: réplica secundária lida e decodificada; não é teste integral de recuperação',
          user_email:user.email,user_role:user.role,
          metadata:{scope:'secondary_sample',storage_id:secondary.id,file_tested:sample.key,objects_metadata_checked:files.length,...restored}
        });
        results.push({source_id:source.id,provider:source.provider,passed:true,scope:'secondary_sample',storage_id:secondary.id,objects_metadata_checked:files.length,file_tested:sample.key.split('/').pop()});
      } catch(error) {
        await e.SaaSSource.update(source.id,{last_dr_test_at:new Date().toISOString(),last_dr_test_status:'failed'}).catch(()=>{});
        await e.AuditLog.create({action:'dr_test_failed',entity_type:'SaaSSource',entity_id:source.id,client_id:source.client_id,description:'DR amostral falhou: '+error.message,user_email:user.email,user_role:user.role,metadata:{scope:'secondary_sample',error:error.message}}).catch(()=>{});
        results.push({source_id:source.id,provider:source.provider,passed:false,scope:'secondary_sample',error:error.message});
      }
    }
    const passed=results.filter(r=>r.passed).length;
    if(results.length && user.email) {
      try {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to:user.email,
          subject:`DR amostral: ${passed}/${results.length} fontes aprovadas`,
          body:`<h2>Verificação amostral da réplica secundária</h2><p>Fontes testadas: ${results.length}. Aprovadas: ${passed}. Falhas: ${results.length-passed}.</p><p>Este resultado não comprova recuperação integral nem RTO. Consulte os detalhes na auditoria do Sentix.</p>`
        });
      } catch (_error) { /* Notificação não altera o resultado do teste. */ }
    }
    return Response.json({success:results.length>0 && passed===results.length,tested:results.length,passed,failed:results.length-passed,scope:'secondary_sample',results,...(!results.length?{error:'Nenhuma fonte com réplica DR elegível para teste'}:{})});
  } catch(error){return Response.json({success:false,error:error.message},{status:500});}
});