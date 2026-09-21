import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { ChevronRight, ChevronDown, Folder, User, Loader2 } from "lucide-react";

const cacheKey = (userId, folderId) => `${userId}|${folderId || "root"}`;

function FolderNode({ user, folder, parentPath, depth, childrenCache, loadingNodes, expanded, selected, onToggleNode, onToggleSelect }) {
  const key = cacheKey(user.id, folder.id);
  const childFolders = childrenCache[key] || [];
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
        ) : childFolders.length === 0 ? (
          <p className="text-[11px] text-foreground/35 py-1" style={{ paddingLeft: (depth + 1) * 14 + 20 }}>Nenhuma subpasta</p>
        ) : (
          childFolders.map(f => (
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
            />
          ))
        )
      )}
    </div>
  );
}

export default function SaasFolderPicker({ tenantId, selection = [], onClose, onConfirm }) {
  const [users, setUsers] = useState(null);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [childrenCache, setChildrenCache] = useState({});
  const [loadingNodes, setLoadingNodes] = useState({});
  const [expanded, setExpanded] = useState(() => new Set());
  const [selected, setSelected] = useState(
    () => new Map(selection.map(s => [cacheKey(s.user_id, s.folder_id), s]))
  );
  const { toast } = useToast();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await base44.functions.invoke("listSaasFolders", { tenant_id: tenantId });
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
  }, [tenantId]);

  const loadChildren = useCallback(async (userId, folderId) => {
    const key = cacheKey(userId, folderId);
    if (childrenCache[key] || loadingNodes[key]) return;
    setLoadingNodes(s => ({ ...s, [key]: true }));
    try {
      const resp = await base44.functions.invoke("listSaasFolders", {
        tenant_id: tenantId,
        user_id: userId,
        folder_id: folderId || undefined,
      });
      if (resp.data?.success) {
        setChildrenCache(c => ({ ...c, [key]: resp.data.folders || [] }));
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha ao listar pastas", variant: "destructive" });
        setChildrenCache(c => ({ ...c, [key]: [] }));
      }
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
      setChildrenCache(c => ({ ...c, [key]: [] }));
    } finally {
      setLoadingNodes(s => ({ ...s, [key]: false }));
    }
  }, [tenantId, childrenCache, loadingNodes]);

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

  const onToggleSelect = (user, folder, path) => {
    const key = cacheKey(user.id, folder.id);
    setSelected(prev => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.set(key, { user_id: user.id, user_email: user.email, folder_id: folder.id, folder_name: folder.name, path });
      }
      return next;
    });
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Selecionar Pastas do OneDrive</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-foreground/50">
          Marque apenas as pastas que devem entrar no backup. Sem seleção, todas as pastas de todos os usuários são backupeadas.
        </p>

        <div className="flex-1 overflow-y-auto border rounded-md p-2 min-h-[200px] max-h-[55vh]">
          {loadingUsers ? (
            <div className="flex items-center justify-center py-10 gap-2 text-foreground/40">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-xs">Carregando usuários do tenant…</span>
            </div>
          ) : !users || users.length === 0 ? (
            <p className="text-xs text-foreground/40 text-center py-10">Nenhum usuário encontrado no tenant</p>
          ) : users.map(u => {
            const uKey = cacheKey(u.id, null);
            const isUserExpanded = expanded.has(uKey);
            const rootFolders = childrenCache[uKey] || [];
            const isLoadingRoot = loadingNodes[uKey];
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
                  ) : rootFolders.length === 0 ? (
                    <p className="text-[11px] text-foreground/35 py-1 pl-6">Nenhuma pasta no OneDrive deste usuário</p>
                  ) : (
                    rootFolders.map(f => (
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
                      />
                    ))
                  )
                )}
              </div>
            );
          })}
        </div>

        <DialogFooter className="items-center">
          <span className="text-xs text-foreground/50 mr-auto">{selected.size} pasta(s) selecionada(s)</span>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => onConfirm(Array.from(selected.values()))}>Confirmar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}