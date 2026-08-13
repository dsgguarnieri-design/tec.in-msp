import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { ListChecks, Plus, Loader2, Trash2, ChevronDown, ChevronRight, Check } from "lucide-react";

function uid() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function TicketChecklist({ ticket, onUpdate }) {
  const { user } = useAuth();
  const isStaff = user?.role === "admin" || user?.role === "gestor";
  const [items, setItems] = useState(Array.isArray(ticket?.checklist) ? ticket.checklist : []);
  const [open, setOpen] = useState(false);
  const [newText, setNewText] = useState("");
  const [saving, setSaving] = useState(false);

  const persist = async (next) => {
    setSaving(true);
    try {
      const updated = await base44.entities.SupportTicket.update(ticket.id, { checklist: next });
      setItems(updated.checklist || next);
      onUpdate?.({ ...ticket, checklist: updated.checklist || next });
    } catch (err) {
      toast({ title: "Erro ao salvar checklist", description: err.message || "Tente novamente.", variant: "destructive" });
      setItems(items);
    } finally {
      setSaving(false);
    }
  };

  const addItem = () => {
    const text = newText.trim();
    if (!text) return;
    const next = [...items, {
      id: uid(),
      text,
      done: false,
      created_by_name: user?.full_name || user?.email || "",
      created_by_email: user?.email || "",
      created_at: new Date().toISOString(),
    }];
    setItems(next);
    setNewText("");
    persist(next);
  };

  const toggleItem = (id) => {
    const next = items.map((item) => item.id === id ? {
      ...item,
      done: !item.done,
      completed_at: !item.done ? new Date().toISOString() : "",
      completed_by_email: !item.done ? (user?.email || "") : "",
    } : item);
    setItems(next);
    persist(next);
  };

  const removeItem = (id) => {
    const next = items.filter((item) => item.id !== id);
    setItems(next);
    persist(next);
  };

  const completed = items.filter((i) => i.done).length;
  const total = items.length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="border-b border-border bg-secondary/10 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-5 py-2 text-left hover:bg-secondary/30 transition-colors"
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground/70">
          <ListChecks className="w-3.5 h-3.5" />
          Checklist
          {total > 0 && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-primary">
              {completed}/{total} · {pct}%
            </span>
          )}
        </span>
        <span className="inline-flex items-center gap-2">
          {saving && <Loader2 className="w-3 h-3 animate-spin text-foreground/40" />}
          {open ? <ChevronDown className="w-3.5 h-3.5 text-foreground/40" /> : <ChevronRight className="w-3.5 h-3.5 text-foreground/40" />}
        </span>
      </button>
      {open && (
        <div className="px-5 pb-3 space-y-1.5">
          {total === 0 && !isStaff && (
            <p className="text-xs text-foreground/40 py-1">Nenhum item de checklist para este chamado.</p>
          )}
          {items.map((item) => (
            <div key={item.id} className="flex items-start gap-2 group">
              <button
                type="button"
                onClick={() => isStaff && toggleItem(item.id)}
                disabled={!isStaff || saving}
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                  item.done
                    ? "border-primary bg-primary text-white"
                    : "border-border bg-background hover:border-primary"
                } ${!isStaff ? "cursor-default" : "cursor-pointer"}`}
                title={item.done ? "Concluído" : "Marcar como concluído"}
              >
                {item.done && <Check className="w-3 h-3" />}
              </button>
              <span className={`flex-1 text-xs leading-snug ${item.done ? "line-through text-foreground/40" : "text-foreground/80"}`}>
                {item.text}
              </span>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  disabled={saving}
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 text-foreground/30 hover:text-destructive"
                  title="Remover item"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
          {isStaff && (
            <div className="flex items-center gap-2 pt-1.5">
              <input
                type="text"
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addItem(); } }}
                placeholder="Adicionar item ao checklist..."
                disabled={saving}
                className="flex-1 h-7 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors disabled:opacity-50"
              />
              <button
                type="button"
                onClick={addItem}
                disabled={!newText.trim() || saving}
                className="inline-flex items-center gap-1 h-7 px-2 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
              >
                <Plus className="w-3 h-3" />
                Adicionar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}