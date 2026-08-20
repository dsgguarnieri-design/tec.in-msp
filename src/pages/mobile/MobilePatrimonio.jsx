import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { useDemoFilter } from "@/contexts/DemoModeContext";
import { useAuth } from "@/lib/AuthContext";
import { hasPermission } from "@/utils/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CATEGORY_LABELS, STATUS_LABELS, STATUS_STYLES } from "@/utils/patrimonio";
import PatrimonioForm from "@/components/tecin/patrimonio/PatrimonioForm";
import PatrimonioDetail from "@/components/tecin/patrimonio/PatrimonioDetail";
import PatrimonioSummary from "@/components/tecin/patrimonio/PatrimonioSummary";
import { Plus, Search, Package, Loader2 } from "lucide-react";

export default function MobilePatrimonio() {
  const demoFilter = useDemoFilter();
  const { user } = useAuth();
  const canWrite = hasPermission(user, "patrimonio.write");
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [clients, setClients] = useState([]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [detailItem, setDetailItem] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, a, i] = await Promise.all([
        base44.entities.Client.filter(demoFilter, "name", 500).catch(() => []),
        base44.entities.Asset.filter(demoFilter, "hostname", 500).catch(() => []),
        base44.entities.PatrimonioItem.filter(demoFilter, "-created_date", 500).catch(() => []),
      ]);
      setClients(c); setAssets(a); setItems(i);
    } catch (err) {
      toast({ title: "Erro ao carregar", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(demoFilter), toast]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (filterCategory && it.category !== filterCategory) return false;
      if (search) {
        const q = search.toLowerCase();
        const blob = [it.name, it.patrimony_tag, it.manufacturer, it.model, it.serial_number, it.location, it.responsible_person].join(" ").toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [items, filterCategory, search]);

  const openNew = () => { setEditItem(null); setFormOpen(true); };
  const openEdit = (item) => { setEditItem(item); setFormOpen(true); setDetailOpen(false); };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-foreground flex items-center gap-2"><Package className="w-5 h-5 text-primary" /> Patrimônio</h1>
        {canWrite && <Button size="sm" onClick={openNew}><Plus className="w-4 h-4 mr-1" /> Novo</Button>}
      </div>

      <PatrimonioSummary items={filtered} />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar item..." className="pl-9" />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setFilterCategory("")} className={`px-3 py-1 rounded-full text-xs whitespace-nowrap ${!filterCategory ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground/70"}`}>Todas</button>
        {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
          <button key={k} onClick={() => setFilterCategory(filterCategory === k ? "" : k)} className={`px-3 py-1 rounded-full text-xs whitespace-nowrap ${filterCategory === k ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground/70"}`}>{v}</button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-foreground/40" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-10 text-foreground/50">
          <Package className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm">Nenhum item cadastrado.</p>
          {canWrite && <Button size="sm" onClick={openNew} className="mt-3"><Plus className="w-4 h-4 mr-1" /> Cadastrar item</Button>}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((it) => (
            <button key={it.id} onClick={() => { setDetailItem(it); setDetailOpen(true); }} className="w-full text-left bg-card border border-border rounded-lg p-3 flex gap-3 active:bg-secondary/60">
              <div className="w-12 h-12 rounded-md bg-secondary flex items-center justify-center shrink-0 overflow-hidden">
                {it.photo_url ? <img src={it.photo_url} alt={`Foto de ${it.name || "item patrimonial"}`} loading="lazy" decoding="async" className="w-full h-full object-cover" /> : <Package className="w-5 h-5 text-foreground/30" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-sm text-foreground truncate">{it.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${STATUS_STYLES[it.status]}`}>{STATUS_LABELS[it.status]}</span>
                </div>
                <div className="text-xs text-foreground/50 font-mono">{it.patrimony_tag || "—"}</div>
                <div className="text-xs text-foreground/60 truncate">{it.location || "—"} · {it.responsible_person || "—"}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      <PatrimonioForm open={formOpen} onOpenChange={setFormOpen} onSaved={load} clients={clients} assets={assets} item={editItem} />
      <PatrimonioDetail open={detailOpen} onOpenChange={setDetailOpen} item={detailItem} onEdit={openEdit} onDeleted={load} assets={assets} canWrite={canWrite} />
    </div>
  );
}
