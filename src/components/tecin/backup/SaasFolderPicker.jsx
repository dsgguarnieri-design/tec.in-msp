import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { ChevronRight, ChevronDown, Folder, FileText, HardDrive, Loader2, User } from "lucide-react";

const cacheKey = (userId, folderId) => `${userId}|${folderId || "root"}`;
const wholeKey = (userId) => cacheKey(userId, "root");
const fileKeyOf = (userId, fileId) => cacheKey(userId, `file:${fileId}`);

function FileRow({ user, file, parentPath, selected, onToggleFile }) {
  const isSel = selected.has(fileKeyOf(user.id, file.id));
  return (
    <label className="flex items-center gap-1.5 flex-1 min-w-0 cursor-pointer py-0.5 pr-2">
      <input
        type="checkbox"
        checked={isSel}
        onChange={() => onToggleFile(user, file, parentPath)}
        className="accent-orange-500 w-3.5 h-3.5 shrink-0"
        aria-label={`Selecionar arquivo ${file.name}`}
      />
      <FileText className={`w-3.5 h-3.5 shrink-0 ${isSel ? "text-orange-500" : "text-foreground/40"}`} />
      <span className="text-xs truncate">{file.name}</span>
      {!!file.size && (
        <span className="text-[10px] text-foreground/35 shrink-0">
          {file.size >= 1024 * 1024
            ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
            : `${Math.max(1, Math.round(file.size / 1024))} KB`}
        </span>
      )}
    </label>
  );
}

function FolderNode({ user, folder, parentPath, depth, childrenCache, loadingNodes, expanded, selected, onToggleNode, onToggleSelect, onToggleFile }) {
  const key = cacheKey(user.id, folder.id);
  const node = childrenCache[key];
  const childFolders = node?.folders || [];
  const childFiles = node?.files || [];
  const isLoading = loadingNodes[key];
  const isExpanded = expanded.has(key);
  const isSelected = selected.has(key);
  const nodePath = parentPath ? `${parentPath}/${folder.name}` : folder.name;

  return (
    <div>
      <div className="flex items-center gap-1 py-0.5 pr-2" style={{ paddingLeft: depth * 14 }}>
        <button
          type="button"
          onClick={() => onToggleNode(user, folder)}
          disabled={folder.child_count === 0}
          className="w-4 h-4 flex items-center justify-center text-foreground/40 shrink-0 disabled:opacity-0"
          aria-label={isExpanded ? `Recolher ${folder.name}` : `Expandir ${folder.name}`}
        >
          {folder.child_count > 0 && (
            isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />
          )}
        </button>
        <label className="flex items-center gap-1.5 flex-1 min-w-0 cursor-pointer py-0.5">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect(user, folder, nodePath)}
            className="accent-orange-500 w-3.5 h-3.5 shrink-0"
            aria-label={`Selecionar ${folder.name}`}
          />
          <Folder className={`w-3.5 h-3.5 shrink-0 ${isSelected ? "text-orange-500" : "text-foreground/40"}`} />
          <span className="text-xs truncate">{folder.name}</span>
        </label>
      </div>
      {isExpanded && (
        isLoading ? (
          <div className="flex items-center gap-1.5 py-1" style={{ paddingLeft: (depth + 1) * 14 + 20 }}>
            <Loader2 className="w-3 h-3 animate-spin text-foreground/40" />
            <span className="text-[11px] text-foreground/40">Carregando…</span>
          </div>
        ) : childFolders.length === 0 && childFiles.length === 0 ? (
          <p className="text-[11px] text-foreground/35 py-1" style={{ paddingLeft: (depth + 1) * 14 + 20 }}>Pasta vazia</p>
        ) : (
          <>
            {childFolders.map(f => (
              <FolderNode
                key={f.id}
                user={user}
                folder={f}
                parentPath={nodePath}
                depth={depth + 1}
                childrenCache={childrenCache}
                loadingNodes={loadingNodes}
                expanded={expanded}
                selected={selected}
                onToggleNode={onToggleNode}
                onToggleSelect={onToggleSelect}
                onToggleFile={onToggleFile}
              />
            ))}
            {childFiles.length > 0 && (
              <div className="border-t border-border/60 mt-1 pt-1" style={{ paddingLeft: (depth + 1) * 14 }}>
                <p className="text-[10px] text-foreground/35 py-0.5">Arquivos nesta pasta</p>
                {childFiles.map(f => (
                  <FileRow key={f.id} user={user} file={f} parentPath={nodePath} selected={selected} onToggleFile={onToggleFile} />
                ))}
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

export default function SaasFolderPicker({ tenantId, provider = "onedrive", selection = [], onClose, onConfirm }) {
  const [users, setUsers] = useState(null);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [childrenCache, setChildrenCache] = useState({});
  const [loadingNodes, setLoadingNodes] = useState({});
  const [expanded, setExpanded] = useState(() => new Set());
  const [selected, setSelected] = useState(
    () => new Map(selection.map(s => [cacheKey(s.user_id, s.folder_id), s]))
  );
  const { toast } = useToast();
  const isSharePoint = provider === "sharepoint";
  const containerLabel = isSharePoint ? "biblioteca" : "usuário";

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await base44.functions.invoke("listSaasFolders", { tenant_id: tenantId, provider });
        if (cancelled) return;
        if (resp.data?.success) {
          setUsers(resp.data.users || []);
        } else {
          toast({ title: "Erro", description: resp.data?.error || "Falha ao listar usuários do tenant", variant: "destructive" });
          setUsers([]);
        }
      } catch (e) {
        if (!cancelled) {
          toast({ title: "Erro", description: e.message, variant: "destructive" });
          setUsers([]);
        }
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    })();
    return () => { cancelled = true; };
  }, [tenantId, provider]);

  const loadChildren = useCallback(async (userId, folderId) => {
    const key = cacheKey(userId, folderId);
    if (childrenCache[key] || loadingNodes[key]) return;
    setLoadingNodes(s => ({ ...s, [key]: true }));
    try {
      const resp = await base44.functions.invoke("listSaasFolders", {
        tenant_id: tenantId,
        provider,
        user_id: userId,
        folder_id: folderId || undefined,
      });
      if (resp.data?.success) {
        setChildrenCache(c => ({ ...c, [key]: { folders: resp.data.folders || [], files: resp.data.files || [] } }));
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha ao listar pastas", variant: "destructive" });
        setChildrenCache(c => ({ ...c, [key]: { folders: [], files: [] } }));
      }
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
      setChildrenCache(c => ({ ...c, [key]: { folders: [], files: [] } }));
    } finally {
      setLoadingNodes(s => ({ ...s, [key]: false }));
    }
  }, [tenantId, provider, childrenCache, loadingNodes]);

  const onToggleNode = (user, folder) => {
    const key = cacheKey(user.id, folder.id);
    if (expanded.has(key)) {
      setExpanded(prev => { const next = new Set(prev); next.delete(key); return next; });
    } else {
      setExpanded(prev => new Set(prev).add(key));
      loadChildren(user.id, folder.id);
    }
  };

  const onToggleUser = (user) => {
    const key = cacheKey(user.id, null);
    if (expanded.has(key)) {
      setExpanded(prev => { const next = new Set(prev); next.delete(key); return next; });
    } else {
      setExpanded(prev => new Set(prev).add(key));
      loadChildren(user.id, null);
    }
  };

  const onToggleWholeUser = (user) => {
    const key = wholeKey(user.id);
    setSelected(prev => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        // usuário inteiro substitui qualquer seleção individual dele
        for (const k of [...next.keys()]) {
          if (k.startsWith(`${user.id}|`)) next.delete(k);
        }
        next.set(key, { user_id: user.id, user_email: user.email, folder_id: "root", folder_name: "", path: "" });
      }
      return next;
    });
  };

  const onToggleSelect = (user, folder, path) => {
    const key = cacheKey(user.id, folder.id);
    setSelected(prev => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.delete(wholeKey(user.id));
        next.set(key, { user_id: user.id, user_email: user.email, folder_id: folder.id, folder_name: folder.name, path });
      }
      return next;
    });
  };

  const onToggleFile = (user, file, parentPath) => {
    const key = fileKeyOf(user.id, file.id);
    setSelected(prev => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.delete(wholeKey(user.id));
        next.set(key, { user_id: user.id, user_email: user.email, folder_id: `file:${file.id}`, folder_name: file.name, path: parentPath });
      }
      return next;
    });
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{isSharePoint ? "Selecionar Conteúdo do SharePoint" : "Selecionar Conteúdo do OneDrive"}</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-foreground/50">
          {isSharePoint
            ? "Escolha bibliotecas inteiras, pastas ou arquivos. Sem seleção, todo o SharePoint é incluído."
            : "Escolha pastas, arquivos avulsos ou o usuário inteiro. Sem seleção, todo o conteúdo de todos os usuários é backupeado."}
        </p>

        <div className="flex-1 overflow-y-auto border rounded-md p-2 min-h-[200px] max-h-[55vh]">
          {loadingUsers ? (
            <div className="flex items-center justify-center py-10 gap-2 text-foreground/40">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-xs">Carregando {isSharePoint ? "sites e bibliotecas" : "usuários do tenant"}…</span>
            </div>
          ) : !users || users.length === 0 ? (
            <p className="text-xs text-foreground/40 text-center py-10">Nenhum conteúdo encontrado no tenant</p>
          ) : users.map(u => {
            const uKey = cacheKey(u.id, null);
            const isUserExpanded = expanded.has(uKey);
            const rootNode = childrenCache[uKey] || {};
            const rootFolders = rootNode.folders || [];
            const rootFiles = rootNode.files || [];
            const isLoadingRoot = loadingNodes[uKey];
            const isWholeSelected = selected.has(wholeKey(u.id));
            return (
              <div key={u.id} className="border-b last:border-b-0 py-1">
                <button
                  type="button"
                  onClick={() => onToggleUser(u)}
                  className="flex items-center gap-1.5 w-full text-left px-1 py-1 hover:bg-muted rounded"
                >
                  {isUserExpanded
                    ? <ChevronDown className="w-3.5 h-3.5 text-foreground/40 shrink-0" />
                    : <ChevronRight className="w-3.5 h-3.5 text-foreground/40 shrink-0" />}
                  <User className="w-3.5 h-3.5 text-foreground/40 shrink-0" />
                  <span className="text-xs font-medium truncate">{u.name || u.email}</span>
                  {u.name && u.email && u.email !== u.name && (
                    <span className="text-[10px] text-foreground/40 truncate">({u.email})</span>
                  )}
                </button>
                {isUserExpanded && (
                  isLoadingRoot ? (
                    <div className="flex items-center gap-1.5 py-1 pl-6">
                      <Loader2 className="w-3 h-3 animate-spin text-foreground/40" />
                      <span className="text-[11px] text-foreground/40">Carregando…</span>
                    </div>
                  ) : (
                    <>
                      <label className="flex items-center gap-1.5 px-1 py-1 cursor-pointer bg-muted/60 rounded mt-0.5">
                        <input
                          type="checkbox"
                          checked={isWholeSelected}
                          onChange={() => onToggleWholeUser(u)}
                          className="accent-orange-500 w-3.5 h-3.5 shrink-0"
                          aria-label={`Selecionar ${isSharePoint ? "a biblioteca inteira" : "o OneDrive inteiro"} de ${u.name || u.email}`}
                        />
                        <HardDrive className={`w-3.5 h-3.5 shrink-0 ${isWholeSelected ? "text-orange-500" : "text-foreground/40"}`} />
                        <span className="text-xs font-medium">{isSharePoint ? "Biblioteca inteira" : "Usuário inteiro"} (pastas + arquivos)</span>
                      </label>
                      {rootFolders.map(f => (
                        <FolderNode
                          key={f.id}
                          user={u}
                          folder={f}
                          parentPath=""
                          depth={0}
                          childrenCache={childrenCache}
                          loadingNodes={loadingNodes}
                          expanded={expanded}
                          selected={selected}
                          onToggleNode={onToggleNode}
                          onToggleSelect={onToggleSelect}
                          onToggleFile={onToggleFile}
                        />
                      ))}
                      {rootFiles.length > 0 && (
                        <div className="border-t border-border/60 mt-1 pt-1">
                          <p className="text-[10px] text-foreground/35 py-0.5 pl-1">Arquivos soltos na raiz</p>
                          {rootFiles.map(f => (
                            <FileRow key={f.id} user={u} file={f} parentPath="" selected={selected} onToggleFile={onToggleFile} />
                          ))}
                        </div>
                      )}
                      {rootFolders.length === 0 && rootFiles.length === 0 && (
                        <p className="text-[11px] text-foreground/35 py-1 pl-6">Nenhum conteúdo nesta {containerLabel}</p>
                      )}
                    </>
                  )
                )}
              </div>
            );
          })}
        </div>

        <DialogFooter className="items-center">
          <span className="text-xs text-foreground/50 mr-auto">{selected.size} item(ns) selecionado(s)</span>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => onConfirm(Array.from(selected.values()))}>Confirmar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}