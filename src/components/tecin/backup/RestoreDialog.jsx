import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RotateCcw, Loader, Folder, File, ChevronRight, ChevronDown, Search, FolderOpen } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { openLocalBackup, restoreLocalEntries } from "./localRestoreDownload";
import { createLocalRestoreTransport } from "./localRestoreTransport";

import {restorePathLabel} from "./localOriginPaths";
const sizeText = bytes => bytes < 1024 ? bytes + " B" : bytes < 1048576 ? (bytes/1024).toFixed(1)+" KB" : bytes < 1073741824 ? (bytes/1048576).toFixed(1)+" MB" : (bytes/1073741824).toFixed(2)+" GB";
const dateText = value => value ? new Date(value).toLocaleString("pt-BR") : "—";
const displayName = name => name.replace(/^origem_\d+_/, "");
const invoke = createLocalRestoreTransport(base44.functions);

export default function RestoreDialog({ open, onOpenChange, backup, job, backups = [], onDataChange }) {
  const { toast } = useToast();
  const versions = useMemo(() => backups.length ? backups : (backup ? [backup] : []), [backups, backup]);
  const [selectedId,setSelectedId] = useState("");
  const selectedBackup = versions.find(item=>item.id===selectedId) || versions[0];
  const [password,setPassword] = useState("");
  const [entries,setEntries] = useState([]);
  const [selected,setSelected] = useState(new Set());
  const [folder,setFolder] = useState("");
  const [expanded,setExpanded] = useState(new Set([""]));
  const [query,setQuery] = useState("");
  const [catalogLoading,setCatalogLoading] = useState(false);
  const [catalogReady,setCatalogReady] = useState(false);
  const [error,setError] = useState("");
  const [destination,setDestination] = useState(null);
  const [restoring,setRestoring] = useState(false);
  const [progress,setProgress] = useState({bytes:0,total:0,name:""});
  const archiveRef = useRef(null);
  const controllerRef = useRef(null);
  const generationRef = useRef(0);
  const firstId = versions[0]?.id || "";
  const encrypted = !!(selectedBackup?.backup_file_path?.endsWith(".enc") || (selectedBackup?.backup_file_path?.endsWith(".json") && job?.encryption_enabled));

  const wasOpenRef = useRef(false);
  useEffect(()=>{ if(open && !wasOpenRef.current) setSelectedId(firstId); wasOpenRef.current=open; },[open,firstId]);

  const loadCatalog = useCallback(async (historyId, secret) => {
    const generation = ++generationRef.current;
    controllerRef.current?.abort();
    await archiveRef.current?.reader.close();
    archiveRef.current = null;
    const controller = new AbortController();
    controllerRef.current = controller;
    setCatalogLoading(true); setCatalogReady(false); setError(""); setEntries([]); setSelected(new Set());
    try {
      const archive = await openLocalBackup(invoke,historyId,secret,controller.signal);
      if (generation !== generationRef.current || controller.signal.aborted) { await archive.reader.close(); return; }
      archiveRef.current = archive;
      setEntries(archive.entries); setCatalogReady(true); setFolder(""); setExpanded(new Set([""]));
    } catch(failure) {
      if(generation===generationRef.current && failure.name!=="AbortError") setError(failure.response?.data?.error || failure.message);
    } finally { if(generation===generationRef.current) setCatalogLoading(false); }
  },[]);

  useEffect(()=>{
    generationRef.current++;
    controllerRef.current?.abort();
    archiveRef.current?.reader.close(); archiveRef.current=null;
    setEntries([]); setSelected(new Set()); setCatalogReady(false); setCatalogLoading(false);
    setPassword(""); setError(""); setDestination(null); setQuery("");
    if(open && selectedBackup?.id && !encrypted) loadCatalog(selectedBackup.id,"");
    return ()=>{generationRef.current++; controllerRef.current?.abort(); archiveRef.current?.reader.close(); archiveRef.current=null;};
  },[open,selectedBackup?.id,encrypted,loadCatalog]);

  const folders = useMemo(()=>{
    const paths = new Set([""]);
    for(const entry of entries) {
      const parts=entry.filename.replace(/\\/g,"/").split("/");
      for(let i=1;i<parts.length;i++) paths.add(parts.slice(0,i).join("/"));
    }
    return [...paths].sort((a,b)=>a.localeCompare(b,"pt-BR")).map(path=>({
      path, name:path ? (/^[A-Za-z]$/.test(path) ? path + ":" : displayName(path.split("/").at(-1))) : "Todos os arquivos",
      parent:path.includes("/") ? path.slice(0,path.lastIndexOf("/")) : "",
      depth:path ? path.split("/").length : 0,
      files:entries.filter(entry=>!path || entry.filename.replace(/\\/g,"/").startsWith(path+"/"))
    }));
  },[entries]);
  const visibleFolders = folders.filter(item=>{
    if(!item.path) return true;
    if(!expanded.has("")) return false;
    const ancestors=item.path.split("/");
    for(let i=1;i<ancestors.length;i++) if(!expanded.has(ancestors.slice(0,i).join("/"))) return false;
    return true;
  });
  const visibleEntries = entries.filter(entry=>{
    const name=entry.filename.replace(/\\/g,"/");
    if(query.trim()) return name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
    if(!folder) return true; // Todos os arquivos: show the complete catalog with origin labels.
    return (name.includes("/") ? name.slice(0,name.lastIndexOf("/")) : "")===folder;
  });
  const toggleFiles = files => setSelected(previous=>{
    const next=new Set(previous), all=files.length>0 && files.every(entry=>next.has(entry.filename));
    for(const entry of files) { if(all) next.delete(entry.filename); else next.add(entry.filename); }
    return next;
  });
  const chooseDestination = async()=>{
    try {
      if(!window.showDirectoryPicker) throw new Error("Use Chrome ou Edge para escolher uma pasta neste computador.");
      const handle=await window.showDirectoryPicker({mode:"readwrite",id:"sentix-local-restore"});
      setDestination(handle);
    } catch(failure) { if(failure.name!=="AbortError") toast({title:"Não foi possível escolher a pasta",description:failure.message,variant:"destructive"}); }
  };
  const restore = async()=>{
    const chosen=entries.filter(entry=>selected.has(entry.filename));
    if(!destination || !chosen.length || !archiveRef.current) return;
    setRestoring(true); setError(""); setProgress({bytes:0,total:chosen.reduce((sum,e)=>sum+e.uncompressedSize,0),name:""});
    const startedAt = performance.now();
    try {
      const restoredFolder=await restoreLocalEntries(chosen,destination,controllerRef.current.signal,(bytes,total,name)=>setProgress({bytes,total,name,rate:bytes/Math.max(1,(performance.now()-startedAt)/1000)}));
      toast({title:"Restauração concluída",description:chosen.length+" arquivo(s) em "+destination.name+"/"+restoredFolder});
      onDataChange?.();
    } catch(failure) {
      setError(failure.name==="AbortError" ? "Restauração cancelada. Os arquivos já concluídos foram mantidos na pasta de destino." : failure.message);
      if(failure.name==="AbortError") {setCatalogReady(false); await archiveRef.current?.reader.close(); archiveRef.current=null;}
    } finally {setRestoring(false);}
  };

  return (
    <Dialog open={open} onOpenChange={value=>{if(!restoring) onOpenChange(value);}}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><RotateCcw className="w-5 h-5 text-primary" />Restaurar backup — {job?.job_name || backup?.job_name || "Job local"}</DialogTitle></DialogHeader>
        {!selectedBackup ? <p className="py-8 text-center text-foreground/50">Nenhuma cópia concluída disponível.</p> : <>
          <div><Label htmlFor="restore-version">Cópia de</Label>
            <select id="restore-version" disabled={restoring || catalogLoading} value={selectedBackup.id} onChange={event=>setSelectedId(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
              {versions.map(item=><option key={item.id} value={item.id}>{dateText(item.started_at)} • {item.files_backed_up || 0} arquivo(s) • {sizeText((item.size_mb || 0)*1048576)}{item.snapshot_format === "sentix-local-v2" ? " de conteúdo • " + sizeText((item.uploaded_size_mb || 0)*1048576) + " novos" : ""}</option>)}
            </select>
          </div>
          {encrypted && !catalogReady && <div className="flex items-end gap-2"><div className="flex-1"><Label htmlFor="local-restore-password">Senha de criptografia</Label><input id="local-restore-password" type="password" autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)} disabled={catalogLoading} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3" /></div><Button disabled={!password || catalogLoading} onClick={()=>loadCatalog(selectedBackup.id,password)}>Ver arquivos</Button></div>}
          {!encrypted && !catalogReady && !catalogLoading && <Button variant="outline" onClick={()=>loadCatalog(selectedBackup.id,"")}>Carregar arquivos</Button>}
          {catalogLoading && <div className="flex items-center justify-center gap-2 py-12"><Loader className="w-5 h-5 animate-spin" />Lendo catálogo da cópia...</div>}
          {error && <div role="alert" className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>}
          {catalogReady && <>
            <div className="flex items-center gap-2"><Search className="w-4 h-4 text-foreground/50" /><input aria-label="Buscar arquivo no backup" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Buscar arquivo pelo nome..." className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm" disabled={restoring} /><span className="text-xs text-foreground/50">{entries.length} arquivo(s)</span></div>
            <p className="truncate rounded-md bg-secondary/30 px-3 py-2 font-mono text-xs" title={restorePathLabel(folder)}>{folder ? restorePathLabel(folder) : "Unidades e diretórios de origem"}</p>
            <div className="grid md:grid-cols-[260px_1fr] rounded-lg border border-border overflow-hidden">
              <div className="h-[320px] overflow-auto border-b md:border-b-0 md:border-r border-border bg-secondary/20 p-2">
                <p className="px-2 py-1 text-xs text-foreground/45">PASTAS</p>
                {visibleFolders.map(item=>{
                  const children=folders.some(child=>child.path && child.parent===item.path);
                  const checked=item.files.length>0 && item.files.every(entry=>selected.has(entry.filename));
                  return <div key={item.path} className={"flex items-center gap-1 rounded px-1 py-2 text-sm "+(folder===item.path ? "bg-secondary" : "")} style={{paddingLeft:4+item.depth*12}}>
                    <button aria-label={"Expandir "+item.name} disabled={!children || restoring} onClick={()=>setExpanded(prev=>{const next=new Set(prev);if(next.has(item.path))next.delete(item.path);else next.add(item.path);return next;})}>{expanded.has(item.path)?<ChevronDown className="w-3 h-3" />:<ChevronRight className="w-3 h-3" />}</button>
                    <input type="checkbox" aria-label={"Selecionar pasta "+item.name} checked={checked} disabled={restoring} onChange={()=>toggleFiles(item.files)} />
                    <button onClick={()=>{setFolder(item.path);setQuery("");setExpanded(prev=>new Set([...prev,item.path]));}} className="min-w-0 flex flex-1 items-center gap-1 text-left" title={restorePathLabel(item.path) || "Todos os arquivos"} disabled={restoring}><Folder className="w-4 h-4 shrink-0 text-primary" /><span className="truncate">{item.name}</span><span className="ml-auto text-xs text-foreground/40">{item.files.length}</span></button>
                  </div>;
                })}
              </div>
              <div className="h-[320px] overflow-auto">
                <div className="sticky top-0 z-10 flex justify-between bg-background px-3 py-2 text-xs text-foreground/45"><span>NOME</span><span>DATA • TAMANHO</span></div>
                {!visibleEntries.length && <p className="p-8 text-center text-sm text-foreground/45">Nenhum arquivo nesta pasta</p>}
                {visibleEntries.map(entry=><label key={entry.filename} className="flex cursor-pointer items-center gap-3 border-t border-border px-3 py-3 hover:bg-secondary/30">
                  <input type="checkbox" checked={selected.has(entry.filename)} disabled={restoring} onChange={()=>toggleFiles([entry])} />
                  <File className="h-4 w-4 shrink-0 text-foreground/50" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm" title={entry.filename}>{displayName(entry.filename.split(/[\\/]/).at(-1))}</span><span className="block truncate text-xs font-mono text-foreground/50" title={entry.originalPath || restorePathLabel(entry.filename)}>{entry.originalPath || restorePathLabel(entry.filename)}</span></span>
                  <span className="text-right text-xs text-foreground/50">{dateText(entry.lastModDate)}<br />{sizeText(entry.uncompressedSize)}</span>
                </label>)}
              </div>
            </div>
            <div className="flex items-center justify-between text-sm"><span>{selected.size} arquivo(s) selecionado(s)</span><Button variant="outline" size="sm" disabled={restoring} onClick={()=>toggleFiles(entries)}>{selected.size===entries.length?"Desmarcar tudo":"Selecionar tudo"}</Button></div>
            <div className="rounded-lg border border-border p-3"><Label>Destino neste computador</Label><div className="mt-2 flex items-center justify-between gap-2"><span className="text-sm text-foreground/60">{destination?.name || "Escolha uma pasta no computador em que está usando o navegador"}</span><Button variant="outline" disabled={restoring} onClick={chooseDestination}><FolderOpen className="mr-2 h-4 w-4" />Escolher pasta</Button></div><p className="mt-2 text-xs text-foreground/45">Chrome/Edge. Os arquivos serão gravados em uma nova subpasta, sem sobrescrever arquivos existentes. Não é necessário agente neste computador.</p></div>
          </>}
          {restoring && <div className="space-y-1"><progress className="w-full" max={progress.total || 1} value={progress.bytes} /><p className="truncate text-xs text-foreground/60">{displayName(progress.name.split(/[\\/]/).at(-1))} • {sizeText(progress.bytes)} / {sizeText(progress.total)}{progress.rate > 0 && " • "+sizeText(progress.rate)+"/s • ~"+Math.ceil(Math.max(0,progress.total-progress.bytes)/progress.rate/60)+" min restantes"}</p></div>}
        </>}
        <DialogFooter><Button variant="outline" disabled={restoring} onClick={()=>onOpenChange(false)}>Fechar</Button>{restoring?<Button variant="destructive" onClick={()=>controllerRef.current?.abort()}>Cancelar restauração</Button>:<Button disabled={!catalogReady || !selected.size || !destination} onClick={restore}><RotateCcw className="mr-2 h-4 w-4" />Restaurar selecionados</Button>}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
