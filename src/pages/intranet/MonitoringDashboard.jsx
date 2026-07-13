import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import MonitoringSummaryCards from "@/components/tecin/monitoring/MonitoringSummaryCards";
import ActivityCharts from "@/components/tecin/monitoring/ActivityCharts";
import SessionTable from "@/components/tecin/monitoring/SessionTable";
import ScreenshotGallery from "@/components/tecin/monitoring/ScreenshotGallery";
import AssetGeoMap from "@/components/tecin/monitoring/AssetGeoMap";
import { Loader2 } from "lucide-react";

const HEARTBEAT_TIMEOUT_MS = 15 * 60 * 1000;

function getEffectiveStatus(asset) {
  if (asset.last_seen_at) {
    const lastSeen = new Date(asset.last_seen_at);
    if (!isNaN(lastSeen.getTime())) {
      return Date.now() - lastSeen.getTime() <= HEARTBEAT_TIMEOUT_MS ? "online" : "offline";
    }
  }
  return asset.status || "offline";
}

function isToday(dateStr) {
  if (!dateStr) return false;
  return new Date(dateStr).toDateString() === new Date().toDateString();
}

export default function MonitoringDashboard() {
  const [assets, setAssets] = useState([]);
  const [activities, setActivities] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [screenshots, setScreenshots] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [assetList, actList, sessList, ssList] = await Promise.all([
        base44.entities.Asset.list("-updated_date", 500),
        base44.entities.AssetActivity.list("-started_at", 200),
        base44.entities.AssetSession.list("-login_time", 100),
        base44.entities.AssetScreenshot.list("-captured_at", 50),
      ]);
      setAssets(assetList);
      setActivities(actList);
      setSessions(sessList);
      setScreenshots(ssList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    const unsubs = [
      base44.entities.Asset.subscribe(() => loadAll()),
      base44.entities.AssetActivity.subscribe(() => loadAll()),
      base44.entities.AssetSession.subscribe(() => loadAll()),
      base44.entities.AssetScreenshot.subscribe(() => loadAll()),
    ];
    return () => unsubs.forEach(u => u && u());
  }, [loadAll]);

  const stats = useMemo(() => ({
    activeSessions: sessions.filter(s => !s.logout_time).length,
    activitiesToday: activities.filter(a => isToday(a.started_at)).length,
    screenshots: screenshots.length,
    onlineAssets: assets.filter(a => getEffectiveStatus(a) === "online").length,
  }), [assets, activities, sessions, screenshots]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-foreground/30" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-0.5">// MONITORAMENTO</div>
        <h1 className="text-2xl font-heading font-bold text-foreground">Atividades & Acessos</h1>
      </div>

      <MonitoringSummaryCards {...stats} />
      <ActivityCharts activities={activities} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <SessionTable sessions={sessions.slice(0, 50)} />
        <ScreenshotGallery screenshots={screenshots} />
      </div>

      <AssetGeoMap assets={assets} />
    </div>
  );
}