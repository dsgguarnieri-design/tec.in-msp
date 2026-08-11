import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import MonitoringSummaryCards from "@/components/tecin/monitoring/MonitoringSummaryCards";
import ActivityCharts from "@/components/tecin/monitoring/ActivityCharts";
import SessionTable from "@/components/tecin/monitoring/SessionTable";
import ScreenshotGallery from "@/components/tecin/monitoring/ScreenshotGallery";
import AssetGeoMap from "@/components/tecin/monitoring/AssetGeoMap";
import TopUsersPanel from "@/components/tecin/monitoring/TopUsersPanel";
import WebsiteUsagePanel from "@/components/tecin/monitoring/WebsiteUsagePanel";
import AlertAutomationPanel from "@/components/tecin/monitoring/AlertAutomationPanel";
import AssetHealthPanel from "@/components/tecin/monitoring/AssetHealthPanel";
import ActiveAlertsPanel from "@/components/tecin/monitoring/ActiveAlertsPanel";
import { Loader2, Filter, Search, RefreshCw, Calendar } from "lucide-react";
import UnderConstruction from "@/components/tecin/UnderConstruction";
import { useAuth } from "@/lib/AuthContext";
import { getEffectiveAssetStatus, ASSET_HEARTBEAT_TIMEOUT_MS } from "@/utils/assetStatus";
import { useDemoFilter } from "@/contexts/DemoModeContext";

const LATEST_AGENT_VERSION = "4.9.9.2";

const PERIOD_OPTIONS = [
  { value: "today", label: "Hoje" },
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
];

function isAgentOutdated(version) {
  const parse = (value) => String(value || "").replace(/^v/i, "").split(".").map((part) => Number.parseInt(part, 10) || 0);
  const current = parse(version);
  const latest = parse(LATEST_AGENT_VERSION);
  const length = Math.max(current.length, latest.length);
  for (let index = 0; index < length; index += 1) {
    if ((current[index] || 0) < (latest[index] || 0)) return true;
    if ((current[index] || 0) > (latest[index] || 0)) return false;
  }
  return false;
}

function formatTotalTime(seconds) {
  if (!seconds) return "0min";
  if (seconds < 3600) return `${Math.round(seconds / 60)}min`;
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return m > 0 ? `${h}h${m}min` : `${h}h`;
}

export default function MonitoringDashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isGestor = user?.role === "gestor";
  const [assets, setAssets] = useState([]);
  const [activities, setActivities] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [screenshots, setScreenshots] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [assetFilter, setAssetFilter] = useState("");
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("today");
  const reloadRef = useRef(0);
  const [statusNow, setStatusNow] = useState(() => Date.now());
  const demoFilter = useDemoFilter();

  const loadAll = useCallback(async () => {
    try {
      const [assetList, actList, sessList, ssList, taskList, alertList, clientList] = await Promise.all([
        base44.entities.Asset.filter(demoFilter, "-updated_date", 500),
        base44.entities.AssetActivity.filter(demoFilter, "-started_at", 1000),
        base44.entities.AssetSession.filter(demoFilter, "-login_time", 500),
        base44.entities.AssetScreenshot.filter(demoFilter, "-captured_at", 50),
        isAdmin ? base44.entities.AssetTask.list("-created_date", 300).catch(() => []) : Promise.resolve([]),
        isAdmin ? base44.entities.MonitoringAlert.filter(demoFilter, "-updated_date", 200).catch(() => []) : Promise.resolve([]),
        base44.entities.Client.filter(demoFilter, "-updated_date", 200).catch(() => []),
      ]);
      const demoAssetIds = new Set(assetList.map(a => a.id));
      setAssets(assetList);
      setActivities(actList.filter(a => demoAssetIds.has(a.asset_id)));
      setSessions(sessList.filter(s => demoAssetIds.has(s.asset_id)));
      setScreenshots(ssList.filter(s => demoAssetIds.has(s.asset_id)));
      setTasks(taskList.filter(t => demoAssetIds.has(t.asset_id)));
      setAlerts(alertList.filter(a => demoAssetIds.has(a.asset_id)));
      setClients(clientList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, JSON.stringify(demoFilter)]);

  useEffect(() => {
    loadAll();
    const debouncedReload = () => {
      clearTimeout(reloadRef.current);
      reloadRef.current = setTimeout(() => loadAll(), 3000);
    };
    const unsubs = [
      base44.entities.Asset.subscribe(debouncedReload),
      base44.entities.AssetActivity.subscribe(debouncedReload),
      base44.entities.AssetSession.subscribe(debouncedReload),
      base44.entities.AssetScreenshot.subscribe(debouncedReload),
    ];
    if (isAdmin) {
      unsubs.push(base44.entities.AssetTask.subscribe(debouncedReload));
      unsubs.push(base44.entities.MonitoringAlert.subscribe(debouncedReload));
    }
    return () => { unsubs.forEach(u => u && u()); clearTimeout(reloadRef.current); };
  }, [loadAll]);

  useEffect(() => {
    const interval = setInterval(() => setStatusNow(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);

  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  }, [loadAll]);

  const periodStart = useMemo(() => {
    const now = new Date();
    if (period === "today") {
      return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    }
    const days = period === "7d" ? 7 : 30;
    return now.getTime() - days * 24 * 60 * 60 * 1000;
  }, [period]);

  const periodActivities = useMemo(() => {
    return activities.filter(a => {
      if (assetFilter && a.asset_id !== assetFilter) return false;
      if (!a.started_at) return false;
      return new Date(a.started_at).getTime() >= periodStart;
    });
  }, [activities, assetFilter, periodStart]);

  const periodSessions = useMemo(() => {
    return sessions.filter(s => {
      if (assetFilter && s.asset_id !== assetFilter) return false;
      if (!s.login_time) return false;
      return new Date(s.login_time).getTime() >= periodStart;
    });
  }, [sessions, assetFilter, periodStart]);

  const periodScreenshots = useMemo(() => {
    return screenshots.filter(s => {
      if (assetFilter && s.asset_id !== assetFilter) return false;
      if (!s.captured_at) return false;
      return new Date(s.captured_at).getTime() >= periodStart;
    });
  }, [screenshots, assetFilter, periodStart]);

  const clientMap = useMemo(() => {
    const map = {};
    clients.forEach(c => { map[c.id] = c; });
    return map;
  }, [clients]);

  const stats = useMemo(() => {
    const totalSeconds = periodActivities.reduce((sum, a) => sum + (a.duration_seconds || 0), 0);
    const uniqueUsers = new Set(periodActivities.map(a => a.username).filter(Boolean)).size;
    const visibleAssets = assetFilter ? assets.filter(a => a.id === assetFilter) : assets;
    const visibleTasks = assetFilter ? tasks.filter(t => t.asset_id === assetFilter) : tasks;
    const visibleAlerts = assetFilter ? alerts.filter(a => a.asset_id === assetFilter) : alerts;

    const criticalAssets = visibleAssets.filter(a => {
      if (!a.registered_by_agent) return false;
      const cpuHigh = typeof a.cpu_usage_pct === "number" && a.cpu_usage_pct >= 85;
      const ramHigh = typeof a.memory_usage_pct === "number" && a.memory_usage_pct >= 85;
      const diskHigh = Array.isArray(a.disks) && a.disks.some(d => d.used_pct >= 90);
      return cpuHigh || ramHigh || diskHigh;
    }).length;

    const recentlyOffline = visibleAssets.filter(a => {
      if (!a.last_seen_at) return false;
      const lastSeen = new Date(a.last_seen_at).getTime();
      if (!Number.isFinite(lastSeen)) return false;
      const diff = statusNow - lastSeen;
      return diff > ASSET_HEARTBEAT_TIMEOUT_MS && diff <= 15 * 60 * 1000;
    }).length;

    return {
      activeSessions: periodSessions.filter(s => !s.logout_time).length,
      activitiesCount: periodActivities.length,
      screenshots: periodScreenshots.length,
      onlineAssets: assets.filter(a => getEffectiveAssetStatus(a, statusNow) === "online").length,
      warningAssets: assets.filter(a => getEffectiveAssetStatus(a, statusNow) === "warning").length,
      totalTime: formatTotalTime(totalSeconds),
      uniqueUsers,
      outdatedAgents: visibleAssets.filter(a => a.registered_by_agent && isAgentOutdated(a.agent_version)).length,
      pendingTasks: visibleTasks.filter(t => ["pending", "processing", "running"].includes(t.status)).length,
      failedTasks: visibleTasks.filter(t => t.status === "failed").length,
      activeAlerts: visibleAlerts.filter(a => a.status === "triggered").length,
      criticalAssets,
      recentlyOffline,
    };
  }, [assets, assetFilter, tasks, alerts, periodActivities, periodSessions, periodScreenshots, statusNow]);

  if (isGestor) {
    return (
      <UnderConstruction
        title="Em Construção"
        message="O monitoramento está em desenvolvimento e em breve estará disponível para gestores."
      />
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-foreground/30" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-0.5">// MONITORAMENTO</div>
          <h1 className="text-2xl font-heading font-bold text-foreground">Atividades & Acessos</h1>
        </div>
        <button
          onClick={handleManualRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Atualizando..." : "Atualizar Dados"}
        </button>
      </div>

      {isAdmin && <AlertAutomationPanel />}

      {/* Period + Asset filter */}
      <div className="bg-card rounded-xl border border-border p-3 mb-4 flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1 shrink-0">
          <Calendar className="w-4 h-4 text-foreground/40 shrink-0" />
          {PERIOD_OPTIONS.map(opt => (
            <button
              key={opt.value}
              onClick={() => setPeriod(opt.value)}
              className={`px-3 py-1.5 text-sm rounded-md font-medium transition-colors ${
                period === opt.value
                  ? "bg-primary text-white"
                  : "border border-border text-foreground/70 hover:border-primary hover:text-primary"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="w-px h-6 bg-border mx-1 shrink-0" />
        <Filter className="w-4 h-4 text-foreground/40 shrink-0" />
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar ativo..."
            className="w-full pl-8 pr-3 py-1.5 text-sm rounded-md border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
          />
        </div>
        <select
          value={assetFilter}
          onChange={e => setAssetFilter(e.target.value)}
          className="text-sm rounded-md border border-input bg-background px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors max-w-[260px]"
        >
          <option value="">Todos os ativos</option>
          {assets
            .filter(a => !search || (a.hostname || "").toLowerCase().includes(search.toLowerCase()))
            .map(a => (
              <option key={a.id} value={a.id}>{a.hostname}</option>
            ))}
        </select>
        {assetFilter && (
          <button
            onClick={() => { setAssetFilter(""); setSearch(""); }}
            className="text-xs text-primary hover:underline font-medium px-2"
          >
            Limpar filtro
          </button>
        )}
      </div>

      <MonitoringSummaryCards {...stats} />

      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          <ActiveAlertsPanel alerts={assetFilter ? alerts.filter(a => a.asset_id === assetFilter) : alerts} />
          <AssetHealthPanel assets={assetFilter ? assets.filter(a => a.id === assetFilter) : assets} />
        </div>
      )}

      <ActivityCharts activities={periodActivities} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <SessionTable sessions={periodSessions.slice(0, 50)} clients={clientMap} />
        <ScreenshotGallery
          screenshots={periodScreenshots}
          canDelete={isAdmin}
          onDeleted={(id) => setScreenshots((current) => current.filter((item) => item.id !== id))}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <TopUsersPanel activities={periodActivities} />
        <WebsiteUsagePanel activities={periodActivities} />
      </div>

      <AssetGeoMap assets={assets} />
    </div>
  );
}