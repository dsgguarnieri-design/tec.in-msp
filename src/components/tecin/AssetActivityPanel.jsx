import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { exportToCSV } from "@/utils/exportCSV";
import { formatDateTime } from "@/utils/formatDate";
import { Camera, Clock, BarChart3, Download, Loader2, Monitor, Globe, AppWindow, ChevronDown, ChevronRight, MapPin, Image as ImageIcon, RefreshCw } from "lucide-react";

function formatDuration(seconds) {
  if (!seconds || seconds < 0) seconds = 0;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function formatSessionDuration(ms) {
  if (!ms || ms < 0) ms = 0;
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

const BROWSER_PROCESSES = ["chrome", "firefox", "msedge", "opera", "iexplore", "brave"];

const getScreenshotFileName = (screenshot, fallback = "captura") => {
  const timestamp = screenshot?.captured_at
    ? new Date(screenshot.captured_at).toISOString().slice(0, 19).replace(/:/g, "-")
    : "sem-data";
  const hostname = String(screenshot?.hostname || fallback)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || fallback;
  const extMatch = String(screenshot?.file_url || "").match(/\.([a-z0-9]+)(?:\?.*)?$/i);
  const ext = extMatch?.[1] || "png";
  return `${hostname}-${timestamp}.${ext}`;
};

const downloadScreenshot = async (screenshot) => {
  if (!screenshot?.file_url) return;

  try {
    const response = await fetch(screenshot.file_url, { cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível baixar a captura.");

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = getScreenshotFileName(screenshot);
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
  } catch (error) {
    toast({
      title: "Não foi possível baixar a captura",
      description: error.message || "Tente novamente em instantes.",
      variant: "destructive",
    });
  }
};

export default function AssetActivityPanel({ asset, isAdmin }) {
  const { user } = useAuth();
  const [tab, setTab] = useState("activity");
  const [activities, setActivities] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [screenshots, setScreenshots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requestingScreenshot, setRequestingScreenshot] = useState(false);
  const [expanded, setExpanded] = useState(true);

  const loadAll = useCallback(async () => {
    if (!asset?.id) return;
    try {
      const [acts, sess, shots] = await Promise.all([
        base44.entities.AssetActivity.filter({ asset_id: asset.id }, "-started_at", 200),
        base44.entities.AssetSession.filter({ asset_id: asset.id }, "-login_time", 100),
        base44.entities.AssetScreenshot.filter({ asset_id: asset.id }, "-captured_at", 50),
      ]);
      setActivities(acts);
      setSessions(sess);
      setScreenshots(shots);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [asset?.id]);

  useEffect(() => {
    loadAll();
    const unsub1 = base44.entities.AssetActivity.subscribe(() => loadAll());
    const unsub2 = base44.entities.AssetSession.subscribe(() => loadAll());
    const unsub3 = base44.entities.AssetScreenshot.subscribe(() => loadAll());
    return () => { unsub1(); unsub2(); unsub3(); };
  }, [loadAll]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await base44.entities.Asset.update(asset.id, { refresh_requested: true });
      toast({ title: "Atualização solicitada", description: "O agente irá enviar os dados de atividade em até 2 minutos." });
    } catch (err) {
      // non-blocking — still reload local data
    }
    await loadAll();
    setRefreshing(false);
  };

  // Aggregate app usage by app_name
  const appUsage = useMemo(() => {
    const map = {};
    for (const a of activities) {
      const key = a.app_name || "unknown";
      if (!map[key]) {
        map[key] = { app_name: key, category: a.category || "application", total_seconds: 0, count: 0, last_used: a.started_at };
      }
      map[key].total_seconds += a.duration_seconds || 0;
      map[key].count += 1;
      if (a.started_at > map[key].last_used) map[key].last_used = a.started_at;
    }
    return Object.values(map).sort((a, b) => b.total_seconds - a.total_seconds);
  }, [activities]);

  const totalActiveSeconds = appUsage.reduce((sum, a) => sum + a.total_seconds, 0);
  const websiteUsage = appUsage.filter((a) => a.category === "website");
  const appOnlyUsage = appUsage.filter((a) => a.category !== "website");
  const maxSeconds = Math.max(...appUsage.map((a) => a.total_seconds), 1);

  const handleRequestScreenshot = async () => {
    setRequestingScreenshot(true);
    try {
      await base44.entities.Asset.update(asset.id, {
        screenshot_requested: true,
        screenshot_requested_by: user?.email || "",
        screenshot_requested_at: new Date().toISOString(),
      });
      toast({ title: "Captura solicitada", description: "O agente irá capturar a tela em até 5 minutos." });
    } catch (err) {
      toast({ title: "Erro", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setRequestingScreenshot(false);
    }
  };

  const handleExportCSV = () => {
    const data = activities.map((a) => ({
      Aplicativo: a.app_name,
      Categoria: a.category === "website" ? "Site" : "Aplicativo",
      Titulo_Janela: a.window_title,
      Usuario: a.username,
      Inicio: formatDateTime(a.started_at),
      Fim: formatDateTime(a.ended_at),
      Duracao_Segundos: a.duration_seconds,
      Duracao: formatDuration(a.duration_seconds),
    }));
    exportToCSV(data, `atividades_${asset.hostname}_${new Date().toISOString().slice(0, 10)}`);
  };

  if (!asset?.activity_monitoring_enabled && asset?.activity_monitoring_enabled === false) {
    return null;
  }

  return (
    <div className="rounded-lg border border-border overflow-hidden">
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center justify-between w-full px-4 py-2.5 bg-secondary/30 hover:bg-secondary/50 transition-colors"
      >
        <span className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5" />
          Atividade e Monitoramento
        </span>
        {expanded ? <ChevronDown className="w-4 h-4 text-foreground/40" /> : <ChevronRight className="w-4 h-4 text-foreground/40" />}
      </button>

      {expanded && (
        <div className="p-4 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="w-5 h-5 text-foreground/30 animate-spin" />
            </div>
          ) : (
            <>
              {/* Tabs */}
              <div className="flex items-center gap-1 border-b border-border overflow-x-auto">
                {[
                  { key: "activity", label: "Uso de Apps", icon: AppWindow },
                  { key: "sessions", label: "Sessões", icon: Clock },
                  { key: "screenshots", label: "Capturas", icon: Camera },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.key}
                      onClick={() => setTab(t.key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                        tab === t.key
                          ? "border-primary text-primary"
                          : "border-transparent text-foreground/50 hover:text-foreground/70"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* Actions */}
              {isAdmin && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={handleManualRefresh}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-border text-foreground/60 hover:border-primary hover:text-primary transition-colors disabled:opacity-50 font-medium"
                    title="Atualizar dados"
                  >
                    <RefreshCw className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`} />
                    Atualizar
                  </button>
                  <button
                    onClick={handleRequestScreenshot}
                    disabled={requestingScreenshot || asset.screenshot_requested}
                    className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-purple-400 text-purple-700 hover:bg-purple-50 transition-colors disabled:opacity-50 font-medium"
                    title={asset.screenshot_requested ? "Captura já solicitada, aguardando agente" : "Solicitar captura de tela"}
                  >
                    {requestingScreenshot ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
                    {asset.screenshot_requested ? "Aguardando..." : "Capturar Tela"}
                  </button>
                  <button
                    onClick={handleExportCSV}
                    disabled={activities.length === 0}
                    className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-border text-foreground/60 hover:border-primary hover:text-primary transition-colors disabled:opacity-50 font-medium"
                  >
                    <Download className="w-3 h-3" />
                    CSV
                  </button>
                </div>
              )}

              {/* Geolocation bar */}
              {asset.public_ip && (
                <div className="flex items-center gap-2 text-xs text-foreground/50 flex-wrap">
                  <MapPin className="w-3.5 h-3.5" />
                  <span className="font-mono-tech">{asset.public_ip}</span>
                  {asset.geo_city && <span>· {asset.geo_city}</span>}
                  {asset.geo_region && <span>· {asset.geo_region}</span>}
                  {asset.geo_country && <span>· {asset.geo_country}</span>}
                </div>
              )}

              {/* Tab content */}
              {tab === "activity" && (
                <div className="space-y-3">
                  {appUsage.length === 0 ? (
                    <p className="text-sm text-foreground/40 text-center py-4">Nenhuma atividade registrada ainda.</p>
                  ) : (
                    <>
                      {/* Summary */}
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-lg bg-secondary/30 p-2 text-center">
                          <p className="text-[10px] text-foreground/50 uppercase">Tempo Total</p>
                          <p className="text-sm font-bold text-foreground">{formatDuration(totalActiveSeconds)}</p>
                        </div>
                        <div className="rounded-lg bg-secondary/30 p-2 text-center">
                          <p className="text-[10px] text-foreground/50 uppercase">Aplicativos</p>
                          <p className="text-sm font-bold text-foreground">{appOnlyUsage.length}</p>
                        </div>
                        <div className="rounded-lg bg-secondary/30 p-2 text-center">
                          <p className="text-[10px] text-foreground/50 uppercase">Sites</p>
                          <p className="text-sm font-bold text-foreground">{websiteUsage.length}</p>
                        </div>
                      </div>

                      {/* App usage bars */}
                      <div className="space-y-1.5 max-h-64 overflow-y-auto">
                        {appUsage.slice(0, 20).map((app, idx) => {
                          const isWebsite = app.category === "website";
                          const pct = Math.round((app.total_seconds / maxSeconds) * 100);
                          return (
                            <div key={idx} className="flex items-center gap-2">
                              <div className="flex items-center gap-1.5 w-32 shrink-0">
                                {isWebsite ? <Globe className="w-3.5 h-3.5 text-blue-500 shrink-0" /> : <AppWindow className="w-3.5 h-3.5 text-foreground/40 shrink-0" />}
                                <span className="text-xs text-foreground/70 truncate">{app.app_name}</span>
                              </div>
                              <div className="flex-1 h-5 rounded-full bg-secondary overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${isWebsite ? "bg-blue-500" : "bg-primary"}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-xs font-mono-tech text-foreground/60 w-16 text-right shrink-0">{formatDuration(app.total_seconds)}</span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Recent activity feed */}
                      <div>
                        <p className="text-[10px] font-heading font-bold text-foreground/50 uppercase mb-1.5">Atividades Recentes</p>
                        <div className="space-y-1 max-h-40 overflow-y-auto">
                          {activities.slice(0, 15).map((a) => (
                            <div key={a.id} className="flex items-center gap-2 text-xs py-0.5">
                              {a.category === "website" ? <Globe className="w-3 h-3 text-blue-500 shrink-0" /> : <AppWindow className="w-3 h-3 text-foreground/30 shrink-0" />}
                              <span className="font-medium text-foreground/70 truncate flex-1">{a.app_name}</span>
                              {a.window_title && <span className="text-foreground/40 truncate hidden sm:block max-w-[200px]">{a.window_title}</span>}
                              <span className="text-foreground/40 shrink-0">{formatDuration(a.duration_seconds)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {tab === "sessions" && (
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {sessions.length === 0 ? (
                    <p className="text-sm text-foreground/40 text-center py-4">Nenhuma sessão registrada.</p>
                  ) : (
                    sessions.map((s) => {
                      const isActive = !s.logout_time;
                      const duration = s.duration_ms || (isActive ? Date.now() - new Date(s.login_time).getTime() : 0);
                      return (
                        <div key={s.id} className="flex items-center gap-2 rounded-lg border border-border p-2">
                          <div className={`w-2 h-2 rounded-full shrink-0 ${isActive ? "bg-green-500 animate-pulse" : "bg-slate-300"}`} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-medium text-foreground/80">{s.username || "—"}</span>
                              {isActive && <span className="text-[10px] px-1 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">Ativa</span>}
                            </div>
                            <div className="text-[10px] text-foreground/40">
                              {formatDateTime(s.login_time)}
                              {s.logout_time && ` → ${formatDateTime(s.logout_time)}`}
                            </div>
                          </div>
                          <span className="text-xs font-mono-tech text-foreground/60 shrink-0">{formatSessionDuration(duration)}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {tab === "screenshots" && (
                <div className="space-y-2">
                  {screenshots.length === 0 ? (
                    <div className="text-center py-6">
                      <ImageIcon className="w-8 h-8 text-foreground/20 mx-auto mb-2" />
                      <p className="text-sm text-foreground/40">Nenhuma captura de tela disponível.</p>
                      {isAdmin && (
                        <p className="text-xs text-foreground/30 mt-1">Clique em "Capturar Tela" para solicitar uma captura.</p>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto">
                      {screenshots.map((ss) => (
                        <div key={ss.id} className="group relative overflow-hidden rounded-lg border border-border transition-colors hover:border-primary/40">
                          <a
                            href={ss.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block"
                          >
                            <img src={ss.file_url} alt={`Captura ${formatDateTime(ss.captured_at)}`} className="h-24 w-full object-cover" />
                          </a>
                          <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
                            <div className="truncate">{formatDateTime(ss.captured_at)}</div>
                          </div>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              void downloadScreenshot(ss);
                            }}
                            className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-950/70 text-white backdrop-blur-sm transition hover:bg-slate-900"
                            title="Baixar captura"
                            aria-label="Baixar captura"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}