import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Mail, Loader2 } from "lucide-react";

export default function SaasMailboxPicker({ tenantId, selection = [], onClose, onConfirm }) {
  const [users, setUsers] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(
    () => new Map(selection.map(s => [s.user_id, s]))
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
          toast({ title: "Erro", description: resp.data?.error || "Falha ao listar contas do tenant", variant: "destructive" });
          setUsers([]);
        }
      } catch (e) {
        if (!cancelled) {
          toast({ title: "Erro", description: e.message, variant: "destructive" });
          setUsers([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [tenantId]);

  const toggleMailbox = (u) => {
    setSelected(prev => {
      const next = new Map(prev);
      if (next.has(u.id)) {
        next.delete(u.id);
      } else {
        next.set(u.id, { user_id: u.id, user_email: u.email });
      }
      return next;
    });
  };

  const selectAll = () => {
    setSelected(new Map((users || []).map(u => [u.id, { user_id: u.id, user_email: u.email }])));
  };

  const clearAll = () => setSelected(new Map());

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Selecionar Caixas de E-mail</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-foreground/50">
          Marque apenas as contas que devem entrar no backup do Exchange. Sem seleção, todas as caixas do tenant são backupeadas.
        </p>

        <div className="flex-1 overflow-y-auto border rounded-md p-2 min-h-[200px] max-h-[55vh]">
          {loading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-foreground/40">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-xs">Carregando contas do tenant…</span>
            </div>
          ) : !users || users.length === 0 ? (
            <p className="text-xs text-foreground/40 text-center py-10">Nenhuma conta encontrada no tenant</p>
          ) : users.map(u => {
            const isSelected = selected.has(u.id);
            return (
              <label
                key={u.id}
                className="flex items-center gap-2 px-2 py-1.5 hover:bg-muted rounded cursor-pointer border-b last:border-b-0"
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleMailbox(u)}
                  className="accent-orange-500 w-3.5 h-3.5 shrink-0"
                  aria-label={`Selecionar ${u.email}`}
                />
                <Mail className={`w-3.5 h-3.5 shrink-0 ${isSelected ? "text-orange-500" : "text-foreground/40"}`} />
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-medium truncate block">{u.name || u.email}</span>
                  {u.name && u.email && u.email !== u.name && (
                    <span className="text-[10px] text-foreground/40 truncate block">{u.email}</span>
                  )}
                </div>
              </label>
            );
          })}
        </div>

        <DialogFooter className="items-center">
          <span className="text-xs text-foreground/50 mr-auto">
            {selected.size === 0 ? "Nenhuma conta selecionada (todas)" : `${selected.size} conta(s) selecionada(s)`}
          </span>
          {!loading && users && users.length > 0 && (
            <>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={selectAll}>Todas</Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={clearAll}>Limpar</Button>
            </>
          )}
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => onConfirm(Array.from(selected.values()))}>Confirmar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}