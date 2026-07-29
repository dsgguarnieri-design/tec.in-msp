import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import SessionTable from "@/components/tecin/monitoring/SessionTable";
import ScreenshotGallery from "@/components/tecin/monitoring/ScreenshotGallery";
import TopUsersPanel from "@/components/tecin/monitoring/TopUsersPanel";
import WebsiteUsagePanel from "@/components/tecin/monitoring/WebsiteUsagePanel";
import AlertAutomationPanel from "@/components/tecin/monitoring/AlertAutomationPanel";
import { Loader2, Activity, Clock, Users, Cpu, Camera, Globe, ChevronDown, ChevronUp, Shield, Bot, ListChecks } from "lucide-react";
import UnderConstruction from "@/components/tecin/UnderConstruction";
import { toast } from "@/components/ui/use-toast";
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

export default function MobileMonitoring() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isGestor = user?.role === "gestor";
  const [assets, setAssets] = useState([]);
  const [activities, setActivities] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [screenshots, setScreenshots] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedSection, setExpandedSection] = useState(null);
  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [requestingScreenshot, setRequestingScreenshot] = useState(false);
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

  const stats = useMemo(() => {
    const totalSeconds = activities.reduce((sum, a) => sum + (a.duration_seconds || 0), 0);
    const uniqueUsers = new Set(activities.map(a => a.username).filter(Boolean)).size;
    return {
      activeSessions: sessions.filter(s => !s.logout_time).length,
      activitiesToday: activities.filter(a => isToday(a.started_at)).length,
      screenshots: screenshots.length,
      onlineAssets: assets.filter(a => getEffectiveAssetStatus(a, statusNow) === "online").length,
      totalTime: formatTotalTime(totalSeconds),
      uniqueUsers,
      outdatedAgents: assets.filter((asset) => asset.registered_by_agent && isAgentOutdated(asset.agent_version)).length,
      pendingTasks: tasks.filter((task) => ["pending", "processing", "running"].includes(task.status)).length,
      failedTasks: tasks.filter((task) => task.status === "failed").length,
    };
  }, [assets, activities, sessions, screenshots, tasks, statusNow]);

  const cards = [
    { label: "Ativos Online", value: stats.onlineAssets, icon: Cpu, color: "text-green-600 bg-green-50" },
    { label: "Sessões Ativas", value: stats.activeSessions, icon: Activity, color: "text-blue-600 bg-blue-50" },
    { label: "Atividades Hoje", value: stats.activitiesToday, icon: Clock, color: "text-amber-600 bg-amber-50" },
    { label: "Usuários Ativos", value: stats.uniqueUsers, icon: Users, color: "text-purple-600 bg-purple-50" },
    { label: "Agentes desatualizados", value: stats.outdatedAgents, icon: Bot, color: stats.outdatedAgents ? "text-red-600 bg-red-50" : "text-green-600 bg-green-50" },
    { label: "Tarefas / falhas", value: `${stats.pendingTasks}/${stats.failedTasks}`, icon: ListChecks, color: stats.failedTasks ? "text-red-600 bg-red-50" : "text-amber-600 bg-amber-50" },
  ];

  const toggleSection = (section) => {
    setExpandedSection(expandedSection === section ? null : section);
  };

  const handleRequestScreenshot = async () => {
    if (!selectedAssetId) {
      toast({ title: "Selecione um ativo", description: "Escolha qual máquina capturar.", variant: "destructive" });
      return;
    }
    const asset = assets.find(a => a.id === selectedAssetId);
    if (asset?.screenshot_requested) {
      toast({ title: "Captura já solicitada", description: "Aguardando o agente responder." });
      return;
    }
    setRequestingScreenshot(true);
    try {
      await base44.entities.Asset.update(selectedAssetId, {
        screenshot_requested: true,
        screenshot_requested_by: user?.email || "",
        screenshot_requested_at: new Date().toISOString(),
      });
      toast({ title: "Captura solicitada", description: "O agente irá capturar a tela em até 10 segundos." });
    } catch (err) {
      toast({ title: "Erro", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setRequestingScreenshot(false);
    }
  };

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

  if (!isAdmin && !isGestor) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Shield className="w-8 h-8 text-foreground/30 mb-2" />
        <p className="text-sm text-foreground/50">Você não tem permissão para acessar o monitoramento.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-0.5">// MONITORAMENTO</div>
        <h1 className="text-xl font-heading font-bold text-foreground">Atividades & Acessos</h1>
      </div>

      {isAdmin && <AlertAutomationPanel compact />}

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3">
        {cards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div key={i} className="bg-card rounded-xl border border-border p-3 flex items-center gap-3">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${card.color}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-bold text-foreground leading-tight">{card.value}</div>
                <div className="text-[11px] text-foreground/50 truncate">{card.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Collapsible: Sessions */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <button
          onClick={() => toggleSection("sessions")}
          className="w-full flex items-center justify-between p-3"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Activity className="w-4 h-4 text-foreground/50" />
            Sessões
            {stats.activeSessions > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">
                {stats.activeSessions} ativa(s)
              </span>
            )}
          </span>
          {expandedSection === "sessions" ? <ChevronUp className="w-4 h-4 text-foreground/40" /> : <ChevronDown className="w-4 h-4 text-foreground/40" />}
        </button>
        {expandedSection === "sessions" && (
          <div className="border-t border-border">
            <SessionTable sessions={sessions.slice(0, 30)} />
          </div>
        )}
      </div>

      {/* Collapsible: Top Users */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <button
          onClick={() => toggleSection("users")}
          className="w-full flex items-center justify-between p-3"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Users className="w-4 h-4 text-foreground/50" />
            Usuários mais ativos
          </span>
          {expandedSection === "users" ? <ChevronUp className="w-4 h-4 text-foreground/40" /> : <ChevronDown className="w-4 h-4 text-foreground/40" />}
        </button>
        {expandedSection === "users" && (
          <div className="border-t border-border">
            <TopUsersPanel activities={activities} />
          </div>
        )}
      </div>

      {/* Collapsible: Websites */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <button
          onClick={() => toggleSection("websites")}
          className="w-full flex items-center justify-between p-3"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Globe className="w-4 h-4 text-foreground/50" />
            Sites mais visitados
          </span>
          {expandedSection === "websites" ? <ChevronUp className="w-4 h-4 text-foreground/40" /> : <ChevronDown className="w-4 h-4 text-foreground/40" />}
        </button>
        {expandedSection === "websites" && (
          <div className="border-t border-border">
            <WebsiteUsagePanel activities={activities} />
          </div>
        )}
      </div>

      {/* Collapsible: Screenshots */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <button
          onClick={() => toggleSection("screenshots")}
          className="w-full flex items-center justify-between p-3"
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Camera className="w-4 h-4 text-foreground/50" />
            Capturas de Tela
            {stats.screenshots > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary text-foreground/60 font-medium">
                {stats.screenshots}
              </span>
            )}
          </span>
          {expandedSection === "screenshots" ? <ChevronUp className="w-4 h-4 text-foreground/40" /> : <ChevronDown className="w-4 h-4 text-foreground/40" />}
        </button>
        {expandedSection === "screenshots" && (
          <div className="border-t border-border p-3 space-y-3">
            {isAdmin && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <select
                    value={selectedAssetId}
                    onChange={(e) => setSelectedAssetId(e.target.value)}
                    className="flex-1 min-w-0 text-sm rounded-lg border border-border bg-input px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  >
                    <option value="">Selecionar ativo...</option>
                    {assets.map(a => (
                      <option key={a.id} value={a.id}>
                        {a.hostname} {a.logged_in_user ? `(${a.logged_in_user})` : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleRequestScreenshot}
                    disabled={requestingScreenshot || !selectedAssetId}
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-primary text-primary-foreground disabled:opacity-50 shrink-0"
                  >
                    {requestingScreenshot ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                    Capturar
                  </button>
                </div>
                {selectedAssetId && assets.find(a => a.id === selectedAssetId)?.screenshot_requested && (
                  <p className="text-[11px] text-amber-600 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Captura já solicitada, aguardando agente...
                  </p>
                )}
              </div>
            )}
            <ScreenshotGallery
              screenshots={screenshots}
              canDelete={isAdmin}
              onDeleted={(id) => setScreenshots((current) => current.filter((item) => item.id !== id))}
            />
          </div>
        )}
      </div>
    </div>
  );
}
