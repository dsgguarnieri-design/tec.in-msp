const PREFIX='sentix-backup-view-v1:';
const TTL=5*60*1000;
export function lastBackupSection(userId,storage=globalThis.sessionStorage){
 try{const section=storage?.getItem(PREFIX+userId+':section');return ['storage','jobs','history','sla','partners','saas','audit'].includes(section)?section:'storage';}catch{return 'storage';}
}
function clean(value) {
 if(Array.isArray(value)) return value.map(clean);
 if(value && typeof value==='object') return Object.fromEntries(Object.entries(value).filter(([key])=>!/password|secret|token|access_key|connection_string/i.test(key)).map(([key,item])=>[key,clean(item)]));
 return value;
}
export function readBackupView(userId,role,demo,section,storage=globalThis.sessionStorage,now=Date.now()) {
 if(!userId || !storage) return null;
 try{
  const item=JSON.parse(storage.getItem(PREFIX+userId+':'+role+':'+demo+':'+section)||'null');
  return item && now-item.at>=0 && now-item.at<TTL && item.data?.success ? item.data : null;
 }catch{return null;}
}
export function saveBackupView(userId,role,demo,section,data,storage=globalThis.sessionStorage,now=Date.now()) {
 if(!userId || !data?.success || !storage)return;
 try{storage.setItem(PREFIX+userId+':section',section);storage.setItem(PREFIX+userId+':'+role+':'+demo+':'+section,JSON.stringify({at:now,data:clean(data)}));}catch{}
}
