import { useCallback, useEffect, useMemo, useState } from "react";
import { BatteryCharging, CircleOff, Gift, Leaf, Loader2, MonitorCheck, Recycle, Route, Search, Wrench, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useIsDemoMode } from "@/contexts/DemoModeContext";

const CATEGORY_LABELS = {
  computador: "Computador", notebook: "Notebook", monitor: "Monitor", impressora: "Impressora",
  servidor: "Servidor", rede: "Rede", movel: "Móvel", periferico: "Periférico",
  smartphone: "Smartphone", tablet: "Tablet", outro: "Outro",
};
const STATUS_LABELS = {
  em_uso: "Em uso", estoque: "Em estoque", manutencao: "Em manutenção",
  descartado: "Descartado", doado: "Doado",
};
const EMPTY_FILTERS = { client_id: "", asset_type: "", category: "", item_status: "", search: "" };
const selectClass = "min-h-11 rounded-md border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600";

function yearsSince(value) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return Math.max(0, (Date.now() - date.getTime()) / 31557600000);
}

function matchesSearch(record, query, keys) {
  if (!query) return true;
  return keys.some((key) => String(record?.[key] || "").toLowerCase().includes(query));
}

function Metric({ icon: Icon, label, value, detail, tone = "emerald" }) {
  const tones = {
    emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    blue: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
    amber: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    violet: "bg-violet-500/10 text-violet-700 dark:text-violet-400",
  };
  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone]}`}><Icon className="h-5 w-5" aria-hidden="true" /></div>
      <p className="mt-4 text-sm text-foreground/55">{label}</p>
      <p className="mt-1 text-3xl font-bold text-foreground">{value}</p>
      <p className="mt-2 text-xs leading-5 text-foreground/45">{detail}</p>
    </article>
  );
}

export default function SustainabilityDashboard() {
  const { user } = useAuth();
  const isDemoMode = useIsDemoMode();
  const [data, setData] = useState({ clients: [], items: [], assets: [], maintenance: [], tickets: [] });
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cleaning, setCleaning] = useState(false);
  const [cleanupMessage, setCleanupMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await base44.functions.invoke("listSustainabilityData", { include_demo: isDemoMode });
      const result = response?.data || {};
      if (!result.success) throw new Error(result.error || "Não foi possível carregar os indicadores.");
      setData({
        clients: result.clients || [], items: result.items || [], assets: result.assets || [],
        maintenance: result.maintenance || [], tickets: result.tickets || [],
      });
    } catch (loadError) {
      setError(loadError?.message || "Não foi possível carregar os indicadores.");
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => { load(); }, [load]);

  const cleanupExpiredScreenshots = async () => {
    setCleaning(true);
    setCleanupMessage("");
    try {
      const response = await base44.functions.invoke("cleanupTelemetry", { retention_days: 90, include_demo: false });
      const result = response?.data || {};
      if (!result.success && result.error) throw new Error(result.error);
      setCleanupMessage(`${result.deleted || 0} captura(s) expirada(s) removida(s).`);
    } catch (cleanupError) {
      setCleanupMessage(cleanupError?.message || "Não foi possível aplicar a retenção agora.");
    } finally {
      setCleaning(false);
    }
  };

  const assetTypes = useMemo(() => [...new Set(data.assets.map((asset) => asset.asset_type).filter(Boolean))].sort(), [data.assets]);
  const categories = useMemo(() => [...new Set(data.items.map((item) => item.category).filter(Boolean))].sort(), [data.items]);

  const filtered = useMemo(() => {
    const query = filters.search.trim().toLowerCase();
    const assets = data.assets.filter((asset) => {
      if (filters.client_id && asset.client_id !== filters.client_id) return false;
      if (filters.asset_type && asset.asset_type !== filters.asset_type) return false;
      return matchesSearch(asset, query, ["hostname", "manufacturer", "model", "serial_number", "operating_system"]);
    });
    const items = data.items.filter((item) => {
      if (filters.client_id && item.client_id !== filters.client_id) return false;
      if (filters.category && item.category !== filters.category) return false;
      if (filters.item_status && item.status !== filters.item_status) return false;
      return matchesSearch(item, query, ["name", "patrimony_tag", "manufacturer", "model", "serial_number", "responsible_person"]);
    });
    const assetIds = new Set(assets.map((asset) => asset.id));
    const maintenance = data.maintenance.filter((record) => assetIds.has(record.asset_id));
    const tickets = data.tickets.filter((ticket) => !filters.client_id || ticket.client_id === filters.client_id);
    return { assets, items, maintenance, tickets };
  }, [data, filters]);

  const metrics = useMemo(() => {
    const ages = filtered.items.map((item) => yearsSince(item.purchase_date)).filter((value) => value != null);
    const averageAge = ages.length ? ages.reduce((sum, value) => sum + value, 0) / ages.length : 0;
    const remoteTickets = filtered.tickets.filter((ticket) => ticket.service_type === "remoto").length;
    const circular = filtered.items.filter((item) => item.status === "doado" || item.refurbished).length;
    const disposed = filtered.items.filter((item) => item.status === "descartado").length;
    const certified = filtered.items.filter((item) => item.status === "descartado" && item.disposal_certificate_url).length;
    const lifecycleKnown = filtered.items.filter((item) => item.purchase_date && Number(item.useful_life_years) > 0).length;
    return { averageAge, remoteTickets, circular, disposed, certified, lifecycleKnown };
  }, [filtered]);

  const hasFilters = Object.values(filters).some(Boolean);
  if (loading) return <div role="status" className="flex justify-center py-24"><Loader2 className="h-7 w-7 animate-spin text-emerald-600" aria-hidden="true" /><span className="sr-only">Carregando indicadores de sustentabilidade</span></div>;
  if (error) return <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/5 p-6"><p className="font-semibold text-red-700 dark:text-red-300">{error}</p><button type="button" onClick={load} className="mt-4 min-h-11 rounded-md border border-border px-4 py-2 text-sm font-semibold">Tentar novamente</button></div>;

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-emerald-600">// Sustentabilidade</p>
          <h1 className="mt-2 text-3xl font-bold text-foreground">TI Verde</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-foreground/55">Indicadores operacionais para prolongar a vida útil, apoiar a economia circular e reduzir desperdícios. Os dados respeitam as empresas autorizadas para o seu perfil.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user?.role === "admin" && <button type="button" onClick={cleanupExpiredScreenshots} disabled={cleaning} className="min-h-11 rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-60">{cleaning ? "Aplicando retenção..." : "Limpar capturas com mais de 90 dias"}</button>}
          <button type="button" onClick={load} className="min-h-11 rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary">Atualizar indicadores</button>
        </div>
      </header>

      {cleanupMessage && <p role="status" aria-live="polite" className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground/70">{cleanupMessage}</p>}

      <section aria-label="Filtros dos indicadores de TI Verde" className="rounded-xl border border-border bg-card p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.4fr_repeat(4,1fr)_auto]">
          <label className="relative block">
            <span className="sr-only">Pesquisar ativos e patrimônio</span>
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-foreground/40" aria-hidden="true" />
            <input value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Buscar equipamento, série..." className={`${selectClass} w-full pl-9`} />
          </label>
          <select aria-label="Filtrar por empresa" value={filters.client_id} onChange={(event) => setFilters((current) => ({ ...current, client_id: event.target.value }))} className={selectClass}>
            <option value="">Todas as empresas autorizadas</option>
            {data.clients.map((client) => <option key={client.id} value={client.id}>{client.name || client.company}</option>)}
          </select>
          <select aria-label="Filtrar por tipo de ativo monitorado" value={filters.asset_type} onChange={(event) => setFilters((current) => ({ ...current, asset_type: event.target.value }))} className={selectClass}>
            <option value="">Todos os tipos de ativo</option>
            {assetTypes.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
          <select aria-label="Filtrar por categoria de patrimônio" value={filters.category} onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))} className={selectClass}>
            <option value="">Todas as categorias</option>
            {categories.map((category) => <option key={category} value={category}>{CATEGORY_LABELS[category] || category}</option>)}
          </select>
          <select aria-label="Filtrar por situação do patrimônio" value={filters.item_status} onChange={(event) => setFilters((current) => ({ ...current, item_status: event.target.value }))} className={selectClass}>
            <option value="">Todas as situações</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} disabled={!hasFilters} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm font-semibold hover:bg-secondary disabled:opacity-40"><X className="h-4 w-4" aria-hidden="true" />Limpar</button>
        </div>
        <p className="mt-3 text-xs text-foreground/45">Exibindo {filtered.assets.length} ativo(s) monitorado(s) e {filtered.items.length} item(ns) de patrimônio em {data.clients.length} empresa(s) autorizada(s).</p>
      </section>

      <section aria-label="Indicadores de sustentabilidade" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={MonitorCheck} label="Idade média conhecida" value={`${metrics.averageAge.toFixed(1)} anos`} detail={`${metrics.lifecycleKnown} itens com aquisição e vida útil registradas.`} />
        <Metric icon={Wrench} label="Manutenções registradas" value={filtered.maintenance.length} detail="Histórico dos ativos exibidos que apoia reparar antes de substituir." tone="amber" />
        <Metric icon={Route} label="Chamados remotos" value={metrics.remoteTickets} detail="Atendimentos das empresas filtradas que podem evitar deslocamentos." tone="blue" />
        <Metric icon={Gift} label="Reuso e doações" value={metrics.circular} detail="Itens filtrados marcados como recondicionados ou doados." tone="violet" />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="circular-title" className="rounded-xl border border-border bg-card p-6">
          <h2 id="circular-title" className="flex items-center gap-2 text-lg font-bold"><Recycle className="h-5 w-5 text-emerald-600" aria-hidden="true" />Economia circular</h2>
          <dl className="mt-5 space-y-4">
            <div className="flex justify-between border-b border-border pb-3"><dt>Itens de patrimônio</dt><dd className="font-bold">{filtered.items.length}</dd></div>
            <div className="flex justify-between border-b border-border pb-3"><dt>Reuso ou doação</dt><dd className="font-bold">{metrics.circular}</dd></div>
            <div className="flex justify-between border-b border-border pb-3"><dt>Descartados</dt><dd className="font-bold">{metrics.disposed}</dd></div>
            <div className="flex justify-between"><dt>Descarte com certificado</dt><dd className="font-bold">{metrics.certified}</dd></div>
          </dl>
        </section>

        <section aria-labelledby="energy-title" className="rounded-xl border border-border bg-card p-6">
          <h2 id="energy-title" className="flex items-center gap-2 text-lg font-bold"><BatteryCharging className="h-5 w-5 text-emerald-600" aria-hidden="true" />Eficiência operacional</h2>
          <ul className="mt-5 space-y-4 text-sm leading-6 text-foreground/65">
            <li className="flex gap-3"><Leaf className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />Mantenha aquisição, vida útil e manutenção atualizadas para comparar reparo e substituição.</li>
            <li className="flex gap-3"><CircleOff className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />Use políticas de desligamento somente quando compatíveis com a operação e aprovadas pela empresa.</li>
            <li className="flex gap-3"><Recycle className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />Registre fornecedor, método e certificado ao descartar equipamentos.</li>
          </ul>
        </section>
      </div>

      <aside className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 text-sm leading-6 text-foreground/65"><strong className="text-foreground">Transparência:</strong> deslocamentos evitados, energia e emissões só devem ser publicados como resultado ambiental quando houver origem dos dados, período e metodologia verificável.</aside>
    </div>
  );
}
