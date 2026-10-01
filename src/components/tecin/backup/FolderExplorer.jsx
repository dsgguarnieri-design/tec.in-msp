import React, { useState, useEffect, useCallback, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { ChevronRight, Folder, FolderOpen, Loader2, ArrowLeft, HardDrive, Check, Plus, File, RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

import { pathCovered, compactSelectedPaths, windowsPathKey } from "./localSourceSelection";
const CACHE_TTL_MS = 5 * 60 * 1000;
const folderExplorerCache = new Map();

const cacheKey = (assetId, path) => `${assetId}::${String(path || "").toLowerCase()}`;
const formatBytes = value => {
  const bytes = Number(value) || 0;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
};
const formatModified = value => value
  ? new Date(value).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "";

export default function FolderExplorer({ open, onOpenChange, assetId, hostname, selectedPaths, onApply }) {
  const { toast } = useToast();
  const requestIdRef = useRef(0);
  const selectedPathsRef = useRef(selectedPaths);
  const toastRef = useRef(toast);
  selectedPathsRef.current = selectedPaths;
  toastRef.current = toast;
  const [currentPath, setCurrentPath] = useState("");
  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingPath, setLoadingPath] = useState(null);
  const [checked, setChecked] = useState([]);

  const applyView = useCallback((path, view) => {
    setFolders(view.folders || []);
    setFiles(view.files || []);
    setCurrentPath(path || "");
  }, []);

  const browse = useCallback(async (path, { force = false } = {}) => {
    if (!assetId) return;
    const normalizedPath = path || "";
    const key = cacheKey(assetId, normalizedPath);
    const cached = folderExplorerCache.get(key);
    const requestId = ++requestIdRef.current;

    if (!force && cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      applyView(normalizedPath, cached);
      setLoading(false);
      setLoadingPath(null);
      return;
    }

    setLoading(true);
    setLoadingPath(normalizedPath);
    try {
      const res = await base44.functions.invoke("browseAssetFolders", { asset_id: assetId, path: normalizedPath });
      if (requestId !== requestIdRef.current) return;
      if (res.data?.success) {
        const view = {
          folders: res.data.folders || [],
          files: res.data.files || [],
          cachedAt: Date.now(),
        };
        folderExplorerCache.set(key, view);
        if (folderExplorerCache.size > 200) folderExplorerCache.delete(folderExplorerCache.keys().next().value);
        applyView(normalizedPath, view);
      } else {
        toastRef.current({ title: "Erro ao navegar", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      if (requestId === requestIdRef.current) {
        toastRef.current({ title: "Erro", description: err.response?.data?.error || err.message, variant: "destructive" });
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setLoadingPath(null);
      }
    }
  }, [assetId, applyView]);

  useEffect(() => {
    if (open && assetId) {
      setChecked(compactSelectedPaths(selectedPathsRef.current || []));
      browse("");
    } else if (!open) {
      requestIdRef.current += 1;
      setLoading(false);
      setLoadingPath(null);
    }
    return () => { requestIdRef.current += 1; };
  }, [open, assetId, browse]);

  const toggleCheck = path => {
    setChecked(previous => {
      if (previous.some(item => windowsPathKey(item) === windowsPathKey(path))) return previous.filter(item => windowsPathKey(item) !== windowsPathKey(path));
      if (pathCovered(path, previous)) return previous;
      return compactSelectedPaths([...previous, path]);
    });
  };

  const navigateTo = path => {
    if (!loading) browse(path);
  };

  const visiblePath = loadingPath !== null ? loadingPath : currentPath;
  const goUp = () => {
    if (!visiblePath || loading) return;
    const parts = visiblePath.replace(/\\$/, "").split("\\");
    parts.pop();
    const parent = parts.join("\\");
    browse(parent === "" || parent.length <= 2 ? "" : parent + "\\");
  };

  const handleApply = () => {
    onApply(compactSelectedPaths(checked));
    onOpenChange(false);
  };

  const hasEntries = folders.length > 0 || files.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-primary" />
            Explorar arquivos e pastas — {hostname || "Ativo"}
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2 text-sm bg-secondary/50 rounded-lg px-3 py-2 min-h-[42px]">
          <Button variant="ghost" size="sm" onClick={goUp} disabled={!visiblePath || loading} className="h-7 px-2">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="flex items-center gap-1 flex-wrap min-w-0 flex-1">
            <button onClick={() => navigateTo("")} disabled={loading} className="text-primary hover:underline font-medium disabled:opacity-50">Meu Computador</button>
            {visiblePath && visiblePath.split("\\").filter(Boolean).map((part, index, parts) => {
              const fullPath = parts.slice(0, index + 1).join("\\") + "\\";
              return (
                <React.Fragment key={fullPath}>
                  <ChevronRight className="w-3 h-3 text-foreground/40" />
                  <button onClick={() => navigateTo(fullPath)} disabled={loading} className="hover:underline truncate disabled:opacity-50">{part}</button>
                </React.Fragment>
              );
            })}
          </div>
          <Button variant="ghost" size="sm" onClick={() => browse(currentPath, { force: true })} disabled={loading} className="h-8 px-2" title="Atualizar esta pasta">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <div className="flex items-center justify-between text-xs text-foreground/50 px-1">
          <span>{folders.length} pasta(s) · {files.length} arquivo(s)</span>
          <span>{loading ? "Consultando o agente..." : "Resultados mantidos em cache por 5 minutos"}</span>
        </div>

        <div className="relative flex-1 overflow-y-auto border border-border rounded-lg min-h-[240px] max-h-[430px]">
          {loading && !hasEntries ? (
            <div className="flex flex-col items-center justify-center h-full py-14">
              <Loader2 className="w-8 h-8 text-primary animate-spin mb-2" />
              <p className="text-sm text-foreground/60">Aguardando o agente responder...</p>
              <p className="text-xs text-foreground/40">Na próxima visita a este caminho, a abertura será instantânea.</p>
            </div>
          ) : !hasEntries ? (
            <div className="text-center py-14 text-foreground/40 text-sm">
              Nenhuma pasta ou arquivo encontrado
            </div>
          ) : (
            <>
              {loading && (
                <div className="sticky top-0 z-10 flex items-center justify-center gap-2 bg-background/95 border-b border-border px-3 py-2 text-xs text-foreground/60">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  Carregando novo caminho...
                </div>
              )}
              <div className={`divide-y divide-border ${loading ? "opacity-60 pointer-events-none" : ""}`}>
                {folders.map(folder => {
                  const isChecked = pathCovered(folder.path, checked);
                  return (
                    <div
                      key={folder.path}
                      className={`flex items-center gap-3 px-3 py-2.5 hover:bg-accent/50 cursor-pointer ${isChecked ? "bg-primary/5" : ""}`}
                      onClick={() => toggleCheck(folder.path)}
                    >
                      <button
                        onClick={event => { event.stopPropagation(); navigateTo(folder.path); }}
                        className="p-1 hover:bg-accent rounded shrink-0"
                        title="Entrar na pasta"
                      >
                        <ChevronRight className="w-4 h-4 text-foreground/60" />
                      </button>
                      <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${isChecked ? "bg-primary border-primary" : "border-border"}`}>
                        {isChecked && <Check className="w-3 h-3 text-white" />}
                      </div>
                      {currentPath === "" ? <HardDrive className="w-4 h-4 text-primary shrink-0" /> : <Folder className="w-4 h-4 text-amber-500 shrink-0" />}
                      <span className="text-sm font-medium truncate flex-1">{folder.name}</span>
                      {folder.has_children && <span className="text-[10px] text-foreground/40 uppercase">contém pastas</span>}
                    </div>
                  );
                })}
                {files.map(file => {
                  const isChecked = pathCovered(file.path, checked);
                  return (
                    <div
                      key={file.path}
                      className={`flex items-center gap-3 px-3 py-2.5 hover:bg-accent/50 cursor-pointer ${isChecked ? "bg-primary/5" : ""}`}
                      onClick={() => toggleCheck(file.path)}
                    >
                      <span className="w-6 shrink-0" />
                      <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${isChecked ? "bg-primary border-primary" : "border-border"}`}>
                        {isChecked && <Check className="w-3 h-3 text-white" />}
                      </div>
                      <File className="w-4 h-4 text-blue-500 shrink-0" />
                      <span className="text-sm truncate flex-1">{file.name}</span>
                      <div className="hidden sm:flex items-center gap-3 text-[11px] text-foreground/40 shrink-0">
                        <span>{formatModified(file.modified_at)}</span>
                        <span className="w-16 text-right">{formatBytes(file.size_bytes)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {checked.length > 0 && (
          <div className="text-sm text-foreground/60 bg-primary/5 border border-primary/15 rounded-lg px-3 py-2">
            <strong className="text-primary">{checked.length}</strong> item(ns) selecionado(s)
          </div>
        )}

        <p className="text-xs text-foreground/50">Selecionar uma pasta inclui todos os arquivos e subpastas. Para retirar essa seleção, desmarque a pasta de origem.</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleApply} disabled={checked.length === 0}>
            <Plus className="w-4 h-4 mr-1" /> Adicionar {checked.length > 0 ? `(${checked.length})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

