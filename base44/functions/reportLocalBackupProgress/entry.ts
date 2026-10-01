import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
export default async function(req) {
  try {
    const secret = Deno.env.get('AGENT_SHARED_SECRET');
    if (req.method !== 'POST' || !secret || req.headers.get('x-agent-secret') !== secret)
      return Response.json({success:false},{status:401});
    const body = await req.json();
    const entities = createClientFromRequest(req).asServiceRole.entities;
    const task = await entities.AssetTask.get(body.task_id);
    if (!task || !['backup_full','backup_incremental'].includes(task.task_type) || !['running','pending'].includes(task.status))
      return Response.json({success:false,error:'Tarefa não está em execução'},{status:409});
    const asset = await entities.Asset.get(task.asset_id);
    if (asset.hostname !== body.hostname || asset.client_id !== body.client_id)
      return Response.json({success:false},{status:403});
    const jobId = task.backup_job_id || task.parameters?.backup_job_id;
    const job = await entities.BackupJob.get(jobId);
    if (job.asset_id !== asset.id || job.last_run_status !== 'running')
      return Response.json({success:false},{status:409});
    const phases = ['preparing','copying','compressing','encrypting','uploading','finalizing'];
    if (!phases.includes(body.phase)) return Response.json({success:false},{status:400});
    const number = value => Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Number(value)||0));
    const total = number(body.bytes_total);
    const done = total ? Math.min(total,number(body.bytes_done)) : number(body.bytes_done);
    const progress = {
      task_id:task.id,phase:body.phase,current_file:String(body.current_file||'').slice(0,1024),
      bytes_done:done,bytes_total:total,files_done:number(body.files_done),
      updated_at:new Date().toISOString()
    };
    await entities.BackupJob.update(job.id,{backup_progress:progress});
    return Response.json({success:true});
  } catch(error) {
    const limited=error.status===429 || error.response?.status===429 || /rate limit|429/i.test(error.message||'');
    return Response.json({success:false,error:limited?'Limite temporário':String(error.message||error)},{status:limited?429:500});
  }
}
