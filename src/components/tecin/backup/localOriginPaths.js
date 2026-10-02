export function originToRestorePath(sourcePath) {
  if (typeof sourcePath !== 'string') return null;
  const normalized = sourcePath.replace(/\//g,'\\');
  if (/^[A-Za-z]:\\/.test(normalized)) return normalized[0].toUpperCase()+'/'+normalized.slice(3).replace(/\\/g,'/');
  if (/^\\\\[^\\]+\\[^\\]+\\/.test(normalized)) return 'Rede/'+normalized.slice(2).replace(/\\/g,'/');
  return null;
}
export function restorePathLabel(path) {
  if (path.startsWith('Rede/')) return '\\\\'+path.slice(5).replace(/\//g,'\\');
  if (/^[A-Za-z](\/|$)/.test(path)) return path[0]+':\\'+path.slice(2).replace(/\//g,'\\');
  return path.replace(/\//g,'\\');
}
// Compatibility for old catalogs whose staging names omitted the source path.
// Only infer an origin when its basename is unique; never guess between drives.
export function inferLegacyOrigin(path, sourcePaths = []) {
  const match=path.match(/^origem_(\d+)_([^/\\]+)(.*)$/);
  if (!match) return '';
  sourcePaths = typeof sourcePaths === 'string' ? sourcePaths.split(/\r?\n/).map(path=>path.trim()).filter(Boolean) : sourcePaths;
  if (!Array.isArray(sourcePaths)) return '';
  const name=match[2], suffix=match[3].replace(/\//g,'\\');
  const candidates=sourcePaths.filter(source=>String(source).replace(/[\\/]+$/,'').split(/[\\/]/).at(-1).toLowerCase()===name.toLowerCase());
  if(candidates.length!==1)return '';
  return candidates[0].replace(/[\\/]+$/,'')+suffix;
}
