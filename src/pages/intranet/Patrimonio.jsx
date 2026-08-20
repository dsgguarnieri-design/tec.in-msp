import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { useDemoFilter } from "@/contexts/DemoModeContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exportToCSV } from "@/utils/exportCSV";
import { CATEGORY_LABELS, STATUS_LABELS, STATUS_STYLES, computeDepreciation, warrantyStatus } from "@/utils/patrimonio";
import { hasPermission } from "@/utils/permissions";
import PatrimonioForm from "@/components/tecin/patrimonio/PatrimonioForm";
import PatrimonioDetail from "@/components/tecin/patrimonio/PatrimonioDetail";
import PatrimonioSummary from "@/components/tecin/patrimonio/PatrimonioSummary";
import PatrimonioTagGenerator from "@/components/tecin/patrimonio/PatrimonioTagGenerator";
import PatrimonioReportModal from "@/components/tecin/patrimonio/PatrimonioReportModal";
import { Plus, Search, Download, Package, Loader2, Wand2, FileText, ChevronDown } from "lucide-react";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

export default function Patrimonio() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const canWrite = hasPermission(user, "patrimonio.write");
  const demoFilter = useDemoFilter();
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [clients, setClients] = useState([]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterClient, setFilterClient] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [detailItem, setDetailItem] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [metricFilter, setMetricFilter] = useState("");
  const [tagGenOpen, setTagGenOpen] = useState(false);
  const [prefillTag, setPrefillTag] = useState("");
  const [reportOpen, setReportOpen] = useState(false);

  const matchesMetric = (it, metric) => {
    if (!metric || metric === "all") return true;
    if (metric === "withValue") return Number(it.purchase_value) > 0;
    if (metric === "depreciated") {
      const dep = computeDepreciation(it);
      return dep != null && Number(it.purchase_value) > 0 && !!it.purchase_date && Number(it.useful_life_years) > 0;
    }
    if (metric === "warrantyOk") {
      const w = warrantyStatus(it);
      return !!w && w.status !== "expired" && w.status !== "critical";
    }
    if (metric === "warrantyAlert") {
      const w = warrantyStatus(it);
      return !!w && (w.status === "expired" || w.status === "critical");
    }
    return true;
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, a, i] = await Promise.all([
        base44.entities.Client.filter(demoFilter, "name", 500).catch(() => []),
        base44.entities.Asset.filter(demoFilter, "hostname", 500).catch(() => []),
        base44.entities.PatrimonioItem.filter(demoFilter, "-created_date", 500).catch(() => []),
      ]);
      setClients(c);
      setAssets(a);
      setItems(i);
    } catch (err) {
      toast({ title: "Erro ao carregar", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(demoFilter), toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (detailItem) {
      const fresh = items.find((i) => i.id === detailItem.id);
      if (fresh && fresh.updated_date !== detailItem.updated_date) setDetailItem(fresh);
    }
  }, [items]);

  const baseFiltered = useMemo(() => {
    return items.filter((it) => {
      if (filterClient && it.client_id !== filterClient) return false;
      if (filterCategory && it.category !== filterCategory) return false;
      if (filterStatus && it.status !== filterStatus) return false;
      if (search) {
        const q = search.toLowerCase();
        const blob = [it.name, it.patrimony_tag, it.manufacturer, it.model, it.serial_number, it.location, it.responsible_person].join(" ").toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [items, filterClient, filterCategory, filterStatus, search]);

  const filtered = useMemo(() => baseFiltered.filter((it) => matchesMetric(it, metricFilter)), [baseFiltered, metricFilter]);

  const handleExportCSV = () => {
    const rows = filtered.map((it) => ({
      Etiqueta: it.patrimony_tag, Nome: it.name, Categoria: CATEGORY_LABELS[it.category] || it.category,
      Fabricante: it.manufacturer, Modelo: it.model, Serie: it.serial_number,
      Local: it.location, Responsavel: it.responsible_person, Status: STATUS_LABELS[it.status] || it.status,
      Aquisicao: it.purchase_date, Valor: it.purchase_value, Garantia: it.warranty_expiration,
      Empresa: it.client_name,
    }));
    exportToCSV(rows, `patrimonio-${new Date().toISOString().slice(0, 10)}`);
  };

  const openNew = () => { setEditItem(null); setPrefillTag(""); setFormOpen(true); };
  const openEdit = (item) => { setEditItem(item); setFormOpen(true); setDetailOpen(false); };
  const handleUseTag = (cid, tag) => {
    setFilterClient(cid);
    setEditItem(null);
    setPrefillTag(tag);
    setFormOpen(true);
  };

  const selectClass = "h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <div className="space-y-5" data-tour="patrimonio-page">
      <div className="flex flex-wrap items-center justify-between gap-3" data-tour="patrimonio-actions">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2"><Package className="w-6 h-6 text-primary" /> Inventário de Patrimônio</h1>
          <p className="text-sm text-foreground/60">Cadastre e acompanhe os equipamentos da empresa</p>
        </div>
        <div className="flex gap-2">
          {canWrite && <Button variant="outline" onClick={() => setTagGenOpen(true)}><Wand2 className="w-4 h-4 mr-1" /> Gerar etiqueta</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={!filtered.length}>
                <Download className="w-4 h-4 mr-1" /> Baixar Relatório
                <ChevronDown className="w-3.5 h-3.5 ml-1 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setReportOpen(true)}>
                <FileText className="w-4 h-4 mr-2" /> Exportar PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportCSV}>
                <Download className="w-4 h-4 mr-2" /> Exportar CSV
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {canWrite && <Button onClick={openNew}><Plus className="w-4 h-4 mr-1" /> Novo item</Button>}
        </div>
      </div>

      <div data-tour="patrimonio-summary">
        <PatrimonioSummary items={baseFiltered} activeMetric={metricFilter} onSelectMetric={setMetricFilter} />
      </div>

      <div className="flex flex-wrap gap-2" data-tour="patrimonio-filters">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, etiqueta, série, local..." className="pl-9" />
        </div>
        {isAdmin && clients.length > 1 && (
          <select value={filterClient} onChange={(e) => setFilterClient(e.target.value)} className={selectClass}>
            <option value="">Todas empresas</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className={selectClass}>
          <option value="">Todas categorias</option>
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={selectClass}>
          <option value="">Todos status</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-foreground/40" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-foreground/50">
          <Package className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p>Nenhum item de patrimônio cadastrado{search || filterCategory || filterStatus || filterClient ? " para os filtros" : ""}.</p>
          {canWrite && <Button onClick={openNew} className="mt-3"><Plus className="w-4 h-4 mr-1" /> Cadastrar primeiro item</Button>}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3" data-tour="patrimonio-list">
          {filtered.map((it) => (
            <button key={it.id} onClick={() => { setDetailItem(it); setDetailOpen(true); }} className="text-left bg-card border border-border rounded-lg p-3 hover:border-primary/40 hover:shadow-sm transition flex gap-3">
              <div className="w-14 h-14 rounded-md bg-secondary flex items-center justify-center shrink-0 overflow-hidden">
                {it.photo_url ? <img src={it.photo_url} alt={`Foto de ${it.name || "item patrimonial"}`} loading="lazy" decoding="async" className="w-full h-full object-cover" /> : <Package className="w-6 h-6 text-foreground/30" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-sm text-foreground truncate">{it.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${STATUS_STYLES[it.status]}`}>{STATUS_LABELS[it.status]}</span>
                </div>
                <div className="text-xs text-foreground/50 font-mono">{it.patrimony_tag || "—"}</div>
                <div className="text-xs text-foreground/60 truncate mt-0.5">{it.location || "—"} · {it.responsible_person || "—"}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      <PatrimonioForm open={formOpen} onOpenChange={setFormOpen} onSaved={load} clients={clients} assets={assets} items={items} item={editItem} defaultClientId={filterClient} prefillTag={prefillTag} />
      <PatrimonioTagGenerator open={tagGenOpen} onOpenChange={setTagGenOpen} clients={clients} items={items} onUseTag={handleUseTag} canConfigure={canWrite} onConfigSaved={load} />
      {reportOpen && <PatrimonioReportModal items={filtered} clients={clients} onClose={() => setReportOpen(false)} />}
      <PatrimonioDetail open={detailOpen} onOpenChange={setDetailOpen} item={detailItem} onEdit={openEdit} onDeleted={load} assets={assets} clients={clients} canWrite={canWrite} />
    </div>
  );
}
