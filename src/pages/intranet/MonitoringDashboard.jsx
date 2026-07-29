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
import { Loader2, Filter, Search, RefreshCw } from "lucide-react";
import UnderConstruction from "@/components/tecin/UnderConstruction";
import { useAuth } from "@/lib/AuthContext";
import { getEffectiveAssetStatus } from "@/utils/assetStatus";

const LATEST_AGENT_VERSION = "4.9.8";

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

function isToday(dateStr) {
  if (!dateStr) return false;
  return new Date(dateStr).toDateString() === new Date().toDateString();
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
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [assetFilter, setAssetFilter] = useState("");
  const [search, setSearch] = useState("");
  const reloadRef = useRef(0);
  const [statusNow, setStatusNow] = useState(() => Date.now());

  const loadAll = useCallback(async () => {
    try {
      const [assetList, actList, sessList, ssList, taskList] = await Promise.all([
        base44.entities.Asset.list("-updated_date", 500),
        base44.entities.AssetActivity.list("-started_at", 200),
        base44.entities.AssetSession.list("-login_time", 100),
        base44.entities.AssetScreenshot.list("-captured_at", 50),
        isAdmin ? base44.entities.AssetTask.list("-created_date", 300).catch(() => []) : Promise.resolve([]),
      ]);
      setAssets(assetList);
      setActivities(actList);
      setSessions(sessList);
      setScreenshots(ssList);
      setTasks(taskList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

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
    if (isAdmin) unsubs.push(base44.entities.AssetTask.subscribe(debouncedReload));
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

  const filteredActivities = useMemo(() => {
    if (!assetFilter) return activities;
    return activities.filter(a => a.asset_id === assetFilter);
  }, [activities, assetFilter]);

  const filteredSessions = useMemo(() => {
    if (!assetFilter) return sessions;
    return sessions.filter(s => s.asset_id === assetFilter);
  }, [sessions, assetFilter]);

  const filteredScreenshots = useMemo(() => {
    if (!assetFilter) return screenshots;
    return screenshots.filter(s => s.asset_id === assetFilter);
  }, [screenshots, assetFilter]);

  const stats = useMemo(() => {
    const totalSeconds = filteredActivities.reduce((sum, a) => sum + (a.duration_seconds || 0), 0);
    const uniqueUsers = new Set(filteredActivities.map(a => a.username).filter(Boolean)).size;
    const visibleAssets = assetFilter ? assets.filter((asset) => asset.id === assetFilter) : assets;
    const visibleTasks = assetFilter ? tasks.filter((task) => task.asset_id === assetFilter) : tasks;
    return {
      activeSessions: filteredSessions.filter(s => !s.logout_time).length,
      activitiesToday: filteredActivities.filter(a => isToday(a.started_at)).length,
      screenshots: filteredScreenshots.length,
      onlineAssets: assets.filter(a => getEffectiveAssetStatus(a, statusNow) === "online").length,
      totalTime: formatTotalTime(totalSeconds),
      uniqueUsers,
      outdatedAgents: visibleAssets.filter((asset) => asset.registered_by_agent && isAgentOutdated(asset.agent_version)).length,
      pendingTasks: visibleTasks.filter((task) => ["pending", "processing", "running"].includes(task.status)).length,
      failedTasks: visibleTasks.filter((task) => task.status === "failed").length,
    };
  }, [assets, assetFilter, tasks, filteredActivities, filteredSessions, filteredScreenshots, statusNow]);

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

      {/* Asset filter */}
      <div className="bg-card rounded-xl border border-border p-3 mb-4 flex items-center gap-2 flex-wrap">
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
      <ActivityCharts activities={filteredActivities} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <SessionTable sessions={filteredSessions.slice(0, 50)} />
        <ScreenshotGallery
          screenshots={filteredScreenshots}
          canDelete={isAdmin}
          onDeleted={(id) => setScreenshots((current) => current.filter((item) => item.id !== id))}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <TopUsersPanel activities={filteredActivities} />
        <WebsiteUsagePanel activities={filteredActivities} />
      </div>

      <AssetGeoMap assets={assets} />
    </div>
  );
}
