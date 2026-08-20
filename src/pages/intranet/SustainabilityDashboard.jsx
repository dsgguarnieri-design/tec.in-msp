import { useCallback, useEffect, useMemo, useState } from "react";
import { BatteryCharging, CircleOff, Gift, Leaf, Loader2, MonitorCheck, Recycle, Route, Wrench } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useDemoFilter } from "@/contexts/DemoModeContext";

function yearsSince(value) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return Math.max(0, (Date.now() - date.getTime()) / 31557600000);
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
  const demoFilter = useDemoFilter();
  const [data, setData] = useState({ items: [], assets: [], maintenance: [], tickets: [] });
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [cleanupMessage, setCleanupMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [items, assets, maintenance, tickets] = await Promise.all([
        base44.entities.PatrimonioItem.filter(demoFilter, "-created_date", 500).catch(() => []),
        base44.entities.Asset.filter(demoFilter, "hostname", 500).catch(() => []),
        base44.entities.AssetMaintenance.filter(demoFilter, "-maintenance_date", 500).catch(() => []),
        base44.entities.SupportTicket.filter(demoFilter, "-created_date", 500).catch(() => []),
      ]);
      setData({ items, assets, maintenance, tickets });
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(demoFilter)]);

  useEffect(() => { load(); }, [load]);

  const cleanupExpiredScreenshots = async () => {
    setCleaning(true);
    setCleanupMessage("");
    try {
      const response = await base44.functions.invoke("cleanupTelemetry", { retention_days: 90, include_demo: false });
      const result = response?.data || {};
      if (!result.success && result.error) throw new Error(result.error);
      setCleanupMessage(`${result.deleted || 0} captura(s) expirada(s) removida(s).`);
    } catch (error) {
      setCleanupMessage(error?.message || "Não foi possível aplicar a retenção agora.");
    } finally {
      setCleaning(false);
    }
  };

  const metrics = useMemo(() => {
    const ages = data.items.map((item) => yearsSince(item.purchase_date)).filter((value) => value != null);
    const averageAge = ages.length ? ages.reduce((sum, value) => sum + value, 0) / ages.length : 0;
    const remoteTickets = data.tickets.filter((ticket) => ticket.service_type === "remoto").length;
    const circular = data.items.filter((item) => item.status === "doado" || item.refurbished).length;
    const disposed = data.items.filter((item) => item.status === "descartado").length;
    const certified = data.items.filter((item) => item.status === "descartado" && item.disposal_certificate_url).length;
    const lifecycleKnown = data.items.filter((item) => item.purchase_date && Number(item.useful_life_years) > 0).length;
    return { averageAge, remoteTickets, circular, disposed, certified, lifecycleKnown };
  }, [data]);

  if (loading) return <div role="status" className="flex justify-center py-24"><Loader2 className="h-7 w-7 animate-spin text-emerald-600" aria-hidden="true" /><span className="sr-only">Carregando indicadores de sustentabilidade</span></div>;

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono-tech text-xs uppercase tracking-[0.22em] text-emerald-600">// Sustentabilidade</p>
          <h1 className="mt-2 text-3xl font-bold text-foreground">TI Verde</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-foreground/55">Indicadores operacionais para prolongar a vida útil, apoiar a economia circular e reduzir desperdícios. Não representam inventário de carbono.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={cleanupExpiredScreenshots} disabled={cleaning} className="min-h-11 rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-60">
            {cleaning ? "Aplicando retenção..." : "Limpar capturas com mais de 90 dias"}
          </button>
          <button type="button" onClick={load} className="min-h-11 rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary">Atualizar indicadores</button>
        </div>
      </header>

      {cleanupMessage && <p role="status" aria-live="polite" className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-foreground/70">{cleanupMessage}</p>}

      <section aria-label="Indicadores de sustentabilidade" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={MonitorCheck} label="Idade média conhecida" value={`${metrics.averageAge.toFixed(1)} anos`} detail={`${metrics.lifecycleKnown} itens com aquisição e vida útil registradas.`} />
        <Metric icon={Wrench} label="Manutenções registradas" value={data.maintenance.length} detail="Histórico que apoia reparar antes de substituir." tone="amber" />
        <Metric icon={Route} label="Chamados remotos" value={metrics.remoteTickets} detail="Atendimentos que podem evitar deslocamentos, conforme o caso." tone="blue" />
        <Metric icon={Gift} label="Reuso e doações" value={metrics.circular} detail="Itens marcados como recondicionados ou doados." tone="violet" />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="circular-title" className="rounded-xl border border-border bg-card p-6">
          <h2 id="circular-title" className="flex items-center gap-2 text-lg font-bold"><Recycle className="h-5 w-5 text-emerald-600" aria-hidden="true" />Economia circular</h2>
          <dl className="mt-5 space-y-4">
            <div className="flex justify-between border-b border-border pb-3"><dt>Itens de patrimônio</dt><dd className="font-bold">{data.items.length}</dd></div>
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

      <aside className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 text-sm leading-6 text-foreground/65">
        <strong className="text-foreground">Transparência:</strong> deslocamentos evitados, energia e emissões só devem ser publicados como resultado ambiental quando houver origem dos dados, período e metodologia verificável.
      </aside>
    </div>
  );
}
