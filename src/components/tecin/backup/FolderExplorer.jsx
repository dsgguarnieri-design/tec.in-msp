import React, { useState, useEffect, useCallback } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { ChevronRight, Folder, FolderOpen, Loader2, ArrowLeft, HardDrive, Check, Plus } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function FolderExplorer({ open, onOpenChange, assetId, hostname, selectedPaths, onApply }) {
  const { toast } = useToast();
  const [currentPath, setCurrentPath] = useState("");
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState([]);

  const browse = useCallback(async (path) => {
    if (!assetId) return;
    setLoading(true);
    try {
      const res = await base44.functions.invoke("browseAssetFolders", { asset_id: assetId, path });
      if (res.data?.success) {
        setFolders(res.data.folders || []);
        setCurrentPath(path || "");
      } else {
        toast({ title: "Erro ao navegar", description: res.data?.error, variant: "destructive" });
        setFolders([]);
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
      setFolders([]);
    } finally {
      setLoading(false);
    }
  }, [assetId, toast]);

  useEffect(() => {
    if (open && assetId) {
      setChecked(selectedPaths || []);
      browse("");
    }
  }, [open, assetId]);

  const toggleCheck = (path) => {
    setChecked(prev => prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]);
  };

  const navigateTo = (path) => {
    browse(path);
  };

  const goUp = () => {
    if (!currentPath) return;
    const parts = currentPath.replace(/\\$/, "").split("\\");
    parts.pop();
    const parent = parts.join("\\");
    if (parent === "" || parent.length <= 2) {
      browse("");
    } else {
      navigateTo(parent + "\\");
    }
  };

  const handleApply = () => {
    onApply(checked);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-primary" />
            Explorar Pastas — {hostname || "Ativo"}
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2 text-sm bg-secondary/50 rounded-md px-3 py-2 min-h-[40px]">
          <Button variant="ghost" size="sm" onClick={goUp} disabled={!currentPath || loading} className="h-7 px-2">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="flex items-center gap-1 flex-wrap min-w-0">
            <button onClick={() => browse("")} className="text-primary hover:underline font-medium">Meu Computador</button>
            {currentPath && currentPath.split("\\").filter(Boolean).map((part, idx, arr) => {
              const fullPath = arr.slice(0, idx + 1).join("\\") + "\\";
              return (
                <React.Fragment key={idx}>
                  <ChevronRight className="w-3 h-3 text-foreground/40" />
                  <button onClick={() => navigateTo(fullPath)} className="hover:underline truncate">{part}</button>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto border border-border rounded-md min-h-[200px] max-h-[400px]">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full py-12">
              <Loader2 className="w-8 h-8 text-primary animate-spin mb-2" />
              <p className="text-sm text-foreground/60">Aguardando o agente responder...</p>
              <p className="text-xs text-foreground/40">O agente consulta novas tarefas a cada poucos segundos</p>
            </div>
          ) : folders.length === 0 ? (
            <div className="text-center py-12 text-foreground/40 text-sm">
              Nenhuma pasta encontrada
            </div>
          ) : (
            <div className="divide-y divide-border">
              {folders.map((folder, idx) => {
                const isChecked = checked.includes(folder.path);
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-2 px-3 py-2 hover:bg-accent/50 cursor-pointer ${isChecked ? "bg-primary/5" : ""}`}
                    onClick={() => toggleCheck(folder.path)}
                  >
                    <button
                      onClick={(e) => { e.stopPropagation(); navigateTo(folder.path); }}
                      className="p-1 hover:bg-accent rounded shrink-0"
                      title="Entrar na pasta"
                    >
                      <ChevronRight className="w-4 h-4 text-foreground/60" />
                    </button>
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${isChecked ? "bg-primary border-primary" : "border-border"}`}>
                      {isChecked && <Check className="w-3 h-3 text-white" />}
                    </div>
                    {currentPath === "" ? (
                      <HardDrive className="w-4 h-4 text-foreground/50 shrink-0" />
                    ) : (
                      <Folder className="w-4 h-4 text-foreground/50 shrink-0" />
                    )}
                    <span className="text-sm truncate">{folder.name}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {checked.length > 0 && (
          <div className="text-sm text-foreground/60 bg-secondary/50 rounded-md px-3 py-2">
            <strong className="text-primary">{checked.length}</strong> pasta(s) selecionada(s)
          </div>
        )}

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