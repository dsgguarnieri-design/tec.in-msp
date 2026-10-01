export const windowsPathKey = path => String(path || '').replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
export const pathCovered = (path, selected) => {
 const key=windowsPathKey(path);
 return selected.some(parent=>{const root=windowsPathKey(parent);return key===root || key.startsWith(root+'\\');});
};
export function compactSelectedPaths(paths) {
 const result=[];
 for(const path of paths.map(value=>value.trim()).filter(Boolean)) {
  if(pathCovered(path,result))continue;
  const root=windowsPathKey(path);
  for(let i=result.length-1;i>=0;i--) if(windowsPathKey(result[i]).startsWith(root+'\\')) result.splice(i,1);
  result.push(path);
 }
 return result;
}
