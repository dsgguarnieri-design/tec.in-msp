import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import {
  Ban, Loader2, Plus, Trash2, Shield, X, Search
} from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { useIsDemoMode } from "@/contexts/DemoModeContext";

export default function BlocklistPanel() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [hashInput, setHashInput] = useState("");
  const [search, setSearch] = useState("");
  const isDemoMode = useIsDemoMode();

  const loadBlocklist = useCallback(async () => {
    if (isDemoMode) { setItems([]); setLoading(false); return; }
    setLoading(true);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "listBlocklist",
        params: { perPage: 100 }
      });
      if (res.data?.success) {
        setItems(res.data.data?.items || []);
      } else {
        toast({ title: "Erro ao buscar blocklist", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => { loadBlocklist(); }, [loadBlocklist]);

  const handleAdd = async () => {
    const hashes = hashInput
      .split(/[\s,\n]+/)
      .map(h => h.trim())
      .filter(h => h.length > 0);
    if (hashes.length === 0) {
      toast({ title: "Nenhum hash informado", description: "Cole um ou mais hashes SHA-256.", variant: "destructive" });
      return;
    }
    setActionLoading("add");
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "addToBlocklist",
        params: { hashes }
      });
      if (res.data?.success) {
        toast({ title: "Hash(es) bloqueado(s)", description: `${hashes.length} item(ns) adicionado(s) ao blocklist.` });
        setHashInput("");
        setShowAdd(false);
        loadBlocklist();
      } else {
        toast({ title: "Erro ao bloquear", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRemove = async (hash) => {
    setActionLoading(`remove-${hash}`);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "removeFromBlocklist",
        params: { hashes: [hash] }
      });
      if (res.data?.success) {
        toast({ title: "Removido do blocklist", description: "O hash foi desbloqueado." });
        loadBlocklist();
      } else {
        toast({ title: "Erro ao remover", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const filtered = items.filter(item => {
    const q = search.toLowerCase();
    return !q ||
      item.hash?.toLowerCase().includes(q) ||
      item.fileName?.toLowerCase().includes(q) ||
      item.description?.toLowerCase().includes(q);
  });

  return (
    <div className="bg-card rounded-xl border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// BLOCKLIST</div>
          <h2 className="text-xl font-heading font-bold text-foreground">Lista de Bloqueio</h2>
          <p className="text-xs text-foreground/50 mt-0.5">Hashes de arquivos bloqueados em todos os endpoints</p>
        </div>
        <button
          onClick={() => setShowAdd(v => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Bloquear Hash
        </button>
      </div>

      {showAdd && (
        <div className="mb-4 rounded-lg border border-border bg-secondary/30 p-4">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-foreground/70">Hash SHA-256 do arquivo (um por linha ou separados por vírgula)</label>
            <button onClick={() => setShowAdd(false)} className="p-1 rounded hover:bg-secondary">
              <X className="w-4 h-4 text-foreground/50" />
            </button>
          </div>
          <textarea
            value={hashInput}
            onChange={e => setHashInput(e.target.value)}
            rows={3}
            placeholder="ex: a1b2c3d4e5f6..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary resize-none"
          />
          <div className="flex justify-end gap-2 mt-2">
            <button
              onClick={() => { setHashInput(""); setShowAdd(false); }}
              className="px-3 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:bg-secondary/50"
            >
              Cancelar
            </button>
            <button
              onClick={handleAdd}
              disabled={actionLoading === "add"}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary/90 disabled:opacity-50"
            >
              {actionLoading === "add" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
              Bloquear
            </button>
          </div>
        </div>
      )}

      {/* Search */}
      {!loading && items.length > 0 && (
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por hash ou nome..."
            className="w-full rounded-md border border-input bg-input pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
          />
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-sm text-foreground/50">Carregando blocklist...</div>
      ) : items.length === 0 ? (
        <div className="text-center py-8">
          <Shield className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
          <p className="text-sm text-foreground/50">Nenhum item no blocklist.</p>
          <p className="text-xs text-foreground/40 mt-1">Bloqueie hashes de arquivos maliciosos para proteger todos os endpoints.</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {filtered.map((item, idx) => (
            <div key={item.id || item.hash || idx} className="flex items-start gap-3 rounded-lg border border-border p-3">
              <Ban className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                {item.fileName && (
                  <div className="text-sm font-semibold text-foreground truncate">{item.fileName}</div>
                )}
                <div className="text-xs font-mono text-foreground/60 break-all">
                  {item.hash}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  {item.addedOn && (
                    <span className="text-xs text-foreground/40">
                      {new Date(item.addedOn).toLocaleString("pt-BR")}
                    </span>
                  )}
                  {item.source && (
                    <span className="text-xs px-1.5 py-0.5 rounded-full bg-secondary text-foreground/60 font-medium">
                      {item.source}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => handleRemove(item.hash)}
                disabled={actionLoading === `remove-${item.hash}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-red-500 hover:text-red-600 transition-colors disabled:opacity-50 shrink-0"
              >
                {actionLoading === `remove-${item.hash}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                Remover
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}