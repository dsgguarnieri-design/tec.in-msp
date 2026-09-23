import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { hasPermission } from '../../shared/permissions.ts';

export default async function(req) {
  try {
    const base44=createClientFromRequest(req);
    const user=await base44.auth.me().catch(()=>null);
    if(!user)return Response.json({success:false,error:'Não autorizado'},{status:401});
    if(!hasPermission(user,'assets.read') || !(hasPermission(user,'assets.write') || hasPermission(user,'agent.use')))return Response.json({success:false,error:'Sem permissão para obter credenciais remotas'},{status:403});
    const {asset_id}=await req.json();
    if(!asset_id)return Response.json({success:false,error:'Ativo obrigatório'},{status:400});
    const e=base44.asServiceRole.entities;
    const asset=await e.Asset.get(asset_id);
    if(!asset)return Response.json({success:false,error:'Ativo indisponível'},{status:404});
    if(user.role!=='admin'){
      const client=asset.client_id ? await e.Client.get(asset.client_id).catch(()=>null) : null;
      const email=String(user.email || '').toLowerCase();
      if(!email || (String(asset.linked_user_email || '').toLowerCase()!==email && !(client?.shared_with || []).some(v=>String(v).toLowerCase()===email)))return Response.json({success:false,error:'Ativo indisponível'},{status:403});
    }
    if(!asset.anydesk_password)return Response.json({success:false,error:'Senha remota não cadastrada'},{status:404});
    await e.AuditLog.create({action:'remote_credential_access',entity_type:'Asset',entity_id:asset.id,client_id:asset.client_id,user_email:user.email,user_role:user.role,description:'Credencial de acesso remoto solicitada explicitamente pelo usuário'});
    return Response.json({success:true,password:asset.anydesk_password},{headers:{'Cache-Control':'no-store'}});
  } catch(_error){return Response.json({success:false,error:'Não foi possível obter a credencial remota'},{status:500});}
}
