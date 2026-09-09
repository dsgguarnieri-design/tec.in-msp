import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import {
  Shield, ShieldAlert, ShieldOff, RefreshCw, ScanLine, Loader2, Bug,
  CheckCircle, AlertTriangle, XCircle, Download, Monitor, ChevronDown,
  FileArchive, ChevronRight, Building2, FileWarning, Zap, Settings2,
  ShieldBan, ShieldCheck, Activity, Trash2
} from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { useIsDemoMode } from "@/contexts/DemoModeContext";
import { usePermission } from "@/hooks/usePermission";
import QuarantineModal from "./QuarantineModal";
import ModulesModal from "./ModulesModal";
import LicenseCard from "./LicenseCard";

const PROTECTION_CONFIG = {
  protected: { label: "Protegido", className: "bg-green-100 text-green-700", icon: CheckCircle },
  at_risk: { label: "Em Risco", className: "bg-amber-100 text-amber-700", icon: AlertTriangle },
  unprotected: { label: "Desprotegido", className: "bg-red-100 text-red-700", icon: XCircle },
};

const LICENSE_CONFIG = {
  active: { label: "Ativa", className: "bg-green-100 text-green-700" },
  expired: { label: "Expirada", className: "bg-red-100 text-red-700" },
  inactive: { label: "Inativa", className: "bg-slate-100 text-slate-500" },
};

export default function BitdefenderPanel({ compact = false }) {
  const [assets, setAssets] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [scanning, setScanning] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [installLinks, setInstallLinks] = useState(null);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [expandedCompanies, setExpandedCompanies] = useState({});
  const [scanMenuAsset, setScanMenuAsset] = useState(null);
  const [quarantineAsset, setQuarantineAsset] = useState(null);
  const [modulesAsset, setModulesAsset] = useState(null);
  const [isolating, setIsolating] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [companyMenuAsset, setCompanyMenuAsset] = useState(null);
  const [movingCompany, setMovingCompany] = useState(null);
  const [activeSessions, setActiveSessions] = useState({});
  const isDemoMode = useIsDemoMode();
  const [demoAssetIds, setDemoAssetIds] = useState(new Set());
  const { can } = usePermission();
  const canWrite = can("security.write");

  const loadAssets = useCallback(async () => {
    try {
      const res = await base44.functions.invoke("listAccessibleAssets", { include_demo: isDemoMode });
      if (!res.data?.success) throw new Error(res.data?.error || "Erro ao carregar ativos");
      const assetData = res.data.assets || [];
      const clientData = res.data.clients || [];
      setAssets(assetData);
      setClients(clientData);
      setDemoAssetIds(new Set(assetData.map(a => a.id)));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  const loadActiveSessions = useCallback(async () => {
    try {
      // AssetSession with logout_time null = active session (user logged in)
      const sessions = await base44.entities.AssetSession.filter({ logout_time: null }, "-login_time", 200);
      const map = {};
      sessions.forEach(s => {
        if (s.asset_id && demoAssetIds.has(s.asset_id)) {
          map[s.asset_id] = {
            username: s.username,
            login_time: s.login_time
          };
        }
      });
      setActiveSessions(map);
    } catch (err) {
      console.error("Erro ao buscar sessões ativas:", err);
    }
  }, [demoAssetIds]);

  useEffect(() => { loadAssets(); }, [loadAssets]);

  useEffect(() => {
    const unsubscribe = base44.entities.Asset.subscribe(() => { loadAssets(); });
    return unsubscribe;
  }, [loadAssets]);

  useEffect(() => {
    loadActiveSessions();
    const interval = setInterval(() => {
      if (document.hidden || !navigator.onLine) return;
      loadActiveSessions();
    }, 60000);
    const unsubscribe = base44.entities.AssetSession.subscribe(() => { loadActiveSessions(); });
    return () => { clearInterval(interval); unsubscribe(); };
  }, [loadActiveSessions, demoAssetIds]);

  const clientMap = {};
  clients.forEach(c => { clientMap[c.id] = c.name || c.company || "Sem Nome"; });

  const avAssets = assets.filter(a => a.av_endpoint_id);
  const protectedCount = avAssets.filter(a => a.av_protection_status === "protected").length;
  const atRiskCount = avAssets.filter(a => a.av_protection_status === "at_risk").length;
  const unprotectedCount = avAssets.filter(a => a.av_protection_status === "unprotected").length;
  const totalThreats = avAssets.reduce((sum, a) => sum + (a.av_threats_count || 0), 0);

  // Group by company
  const grouped = {};
  avAssets.forEach(a => {
    const name = clientMap[a.client_id] || "Sem Empresa";
    if (!grouped[name]) grouped[name] = [];
    grouped[name].push(a);
  });
  const companyGroups = Object.entries(grouped).sort((a, b) => a[0].localeCompare(b[0]));

  const toggleCompany = (name) => {
    setExpandedCompanies(prev => ({ ...prev, [name]: !prev[name] }));
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", { action: "syncEndpoints" });
      if (res.data?.success) {
        toast({ title: "Sincronização concluída", description: res.data.data?.message || "Endpoints sincronizados." });
        loadAssets();
      } else {
        toast({ title: "Erro na sincronização", description: res.data?.error || "Tente novamente.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro na sincronização", description: err.message, variant: "destructive" });
    } finally {
      setSyncing(false);
    }
  };

  const handleScan = async (asset, scanType) => {
    if (!asset.av_endpoint_id) return;
    setScanMenuAsset(null);
    setScanning(asset.id);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "triggerScan",
        params: { endpointIds: [asset.av_endpoint_id], scanType }
      });
      if (res.data?.success) {
        const scanLabel = scanType === 2 ? "Scan completo" : "Scan rápido";
        toast({ title: `${scanLabel} iniciado`, description: `Solicitado para ${asset.hostname}.` });
        loadAssets();
      } else {
        toast({ title: "Erro ao iniciar scan", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro ao iniciar scan", description: err.message, variant: "destructive" });
    } finally {
      setScanning(null);
    }
  };

  const handleDownloadInstaller = async () => {
    if (installLinks) { setShowDownloadMenu(v => !v); return; }
    setDownloading(true);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", { action: "getInstallationLinks" });
      if (res.data?.success) {
        setInstallLinks(res.data.data);
        setShowDownloadMenu(true);
      } else {
        toast({ title: "Erro ao buscar instalador", description: res.data?.error || "Tente novamente.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro ao buscar instalador", description: err.message, variant: "destructive" });
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadFile = (url, label) => {
    if (!url) {
      toast({ title: "Link indisponível", description: "Não há link de download para esta opção.", variant: "destructive" });
      return;
    }
    window.open(url, "_blank");
    setShowDownloadMenu(false);
    toast({ title: "Download iniciado", description: `${label} — verifique seu navegador.` });
  };

  const handleIsolate = async (asset) => {
    if (!asset.av_endpoint_id) return;
    const confirmed = window.confirm(
      `ATENÇÃO: Isolar o endpoint "${asset.hostname}" da rede?\n\n` +
      `O endpoint será desconectado da rede, impedindo comunicação com outros dispositivos.\n` +
      `O Bitdefender continuará ativo e o endpoint poderá ser restaurado a qualquer momento.\n\n` +
      `Confirma o isolamento?`
    );
    if (!confirmed) return;
    setIsolating(asset.id);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "isolateEndpoint",
        params: { endpointId: asset.av_endpoint_id }
      });
      if (res.data?.success) {
        toast({ title: "Isolamento solicitado", description: `${asset.hostname} será isolado da rede.` });
        await base44.entities.Asset.update(asset.id, { av_is_isolated: true });
      } else {
        toast({ title: "Erro ao isolar", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setIsolating(null);
    }
  };

  const handleMoveCompany = async (asset, newClientId, newClientName) => {
    setCompanyMenuAsset(null);
    setMovingCompany(asset.id);
    try {
      await base44.entities.Asset.update(asset.id, { client_id: newClientId });
      toast({ title: "Empresa alterada", description: `${asset.hostname} movido para ${newClientName}.` });
    } catch (err) {
      toast({ title: "Erro ao alterar empresa", description: err.message, variant: "destructive" });
    } finally {
      setMovingCompany(null);
    }
  };

  const handleRestoreFromIsolation = async (asset) => {
    if (!asset.av_endpoint_id) return;
    const confirmed = window.confirm(
      `Restaurar o endpoint "${asset.hostname}" para a rede?\n\n` +
      `O isolamento será removido e o endpoint voltará a se comunicar normalmente.`
    );
    if (!confirmed) return;
    setIsolating(asset.id);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "restoreEndpoint",
        params: { endpointId: asset.av_endpoint_id }
      });
      if (res.data?.success) {
        toast({ title: "Restauração solicitada", description: `${asset.hostname} será reconectado à rede.` });
        await base44.entities.Asset.update(asset.id, { av_is_isolated: false });
      } else {
        toast({ title: "Erro ao restaurar", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setIsolating(null);
    }
  };

  const handleRemoveEndpoint = async (asset) => {
    if (!asset.av_endpoint_id) return;
    const confirmed = window.confirm(
      `Remover o dispositivo "${asset.hostname}" da segurança?\n\n` +
      `O endpoint será excluído do console Bitdefender GravityZone e sairá da lista desta aba.\n` +
      `O ativo continuará cadastrado na aba Ativos.\n\n` +
      `Esta ação não pode ser desfeita.`
    );
    if (!confirmed) return;
    setRemoving(asset.id);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "removeEndpoint",
        params: { endpointId: asset.av_endpoint_id }
      });
      if (res.data?.success) {
        toast({ title: "Dispositivo removido", description: `${asset.hostname} foi removido da aba de segurança.` });
        loadAssets();
      } else {
        toast({ title: "Erro ao remover", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setRemoving(null);
    }
  };

  const summaryCards = [
    { label: "Protegidos", value: protectedCount, icon: Shield, className: "bg-green-50 text-green-700 border-green-200" },
    { label: "Em Risco", value: atRiskCount, icon: ShieldAlert, className: "bg-amber-50 text-amber-700 border-amber-200" },
    { label: "Desprotegidos", value: unprotectedCount, icon: ShieldOff, className: "bg-red-50 text-red-700 border-red-200" },
    { label: "Ameaças Ativas", value: totalThreats, icon: Bug, className: "bg-red-50 text-red-700 border-red-200" },
  ];

  return (
    <div className="bg-card rounded-xl border border-border p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// SEGURANÇA BITDEFENDER</div>
          <h2 className="text-xl font-heading font-bold text-foreground">Proteção de Endpoints</h2>
        </div>
        <div className="flex items-center gap-2">
          {/* License card */}
          <LicenseCard />
          {/* Download installer dropdown */}
          <div className="relative">
            <button
              onClick={handleDownloadInstaller}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-border text-sm font-semibold text-foreground/80 hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {downloading ? "Buscando..." : "Baixar Instalador"}
              {!downloading && <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showDownloadMenu && installLinks && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowDownloadMenu(false)} />
                <div className="absolute right-0 top-full mt-1 z-50 w-72 bg-popover rounded-lg border border-border shadow-lg overflow-hidden">
                  <div className="px-3 py-2 bg-secondary/50 border-b border-border">
                    <span className="text-xs font-semibold text-foreground/70 uppercase tracking-wide">Instalador Bitdefender</span>
                  </div>
                  {installLinks.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-foreground/50">Nenhum pacote disponível.</div>
                  ) : (
                    installLinks.map((pkg, idx) => (
                      <div key={idx} className="border-b border-border last:border-b-0">
                        {pkg.packageName && (
                          <div className="px-3 pt-2 pb-1 text-xs font-bold text-foreground truncate">{pkg.packageName}</div>
                        )}
                        <button
                          onClick={() => handleDownloadFile(pkg.installLinkWindows, "Windows (Install Link)")}
                          className="w-full flex items-center gap-2 px-3 py-2 hover:bg-secondary/50 transition-colors text-left"
                        >
                          <Monitor className="w-4 h-4 text-primary shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-foreground">Windows — Instalador Rápido</div>
                            <div className="text-[10px] text-foreground/50">Download pequeno, baixa e instala</div>
                          </div>
                        </button>
                        <button
                          onClick={() => handleDownloadFile(pkg.fullKitWindowsX64, "Windows (Full Kit x64)")}
                          className="w-full flex items-center gap-2 px-3 py-2 hover:bg-secondary/50 transition-colors text-left"
                        >
                          <FileArchive className="w-4 h-4 text-primary shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-foreground">Windows — Kit Completo (64-bit)</div>
                            <div className="text-[10px] text-foreground/50">Instalação offline</div>
                          </div>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
          {/* Sync button */}
          {canWrite && (
          <button
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            {syncing ? "Sincronizando..." : "Sincronizar"}
          </button>
          )}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {summaryCards.map(card => {
          const Icon = card.icon;
          return (
            <div key={card.label} className={`rounded-lg border p-4 ${card.className}`}>
              <div className="flex items-center justify-between mb-1">
                <Icon className="w-5 h-5" />
                <span className="text-2xl font-heading font-bold">{card.value}</span>
              </div>
              <p className="text-xs font-medium opacity-80">{card.label}</p>
            </div>
          );
        })}
      </div>

      {!compact && (
        <>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-heading font-bold text-foreground">Endpoints por Empresa</h3>
            <span className="text-xs text-foreground/50">{avAssets.length} endpoints · {companyGroups.length} empresas</span>
          </div>

          {loading ? (
            <div className="text-center py-8 text-sm text-foreground/50">Carregando...</div>
          ) : avAssets.length === 0 ? (
            <div className="text-center py-8">
              <Shield className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
              <p className="text-sm text-foreground/50">Nenhum endpoint sincronizado.</p>
              <p className="text-xs text-foreground/40 mt-1">Clique em "Sincronizar" para buscar endpoints do Bitdefender.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {companyGroups.map(([companyName, companyAssets]) => {
                const isExpanded = expandedCompanies[companyName] !== false; // default expanded
                const compProtected = companyAssets.filter(a => a.av_protection_status === "protected").length;
                const compAtRisk = companyAssets.filter(a => a.av_protection_status === "at_risk").length;
                const compUnprotected = companyAssets.filter(a => a.av_protection_status === "unprotected").length;
                return (
                  <div key={companyName} className="rounded-lg border border-border">
                    {/* Company header */}
                    <button
                      onClick={() => toggleCompany(companyName)}
                      className="w-full flex items-center gap-2 px-4 py-3 bg-secondary/30 hover:bg-secondary/50 transition-colors text-left rounded-t-lg"
                    >
                      <ChevronRight className={`w-4 h-4 text-foreground/50 transition-transform shrink-0 ${isExpanded ? "rotate-90" : ""}`} />
                      <Building2 className="w-4 h-4 text-primary shrink-0" />
                      <span className="text-sm font-semibold text-foreground flex-1 truncate">{companyName}</span>
                      <div className="flex items-center gap-1.5 text-xs">
                        {compProtected > 0 && <span className="px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">{compProtected} ok</span>}
                        {compAtRisk > 0 && <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">{compAtRisk} risco</span>}
                        {compUnprotected > 0 && <span className="px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 font-medium">{compUnprotected} desc</span>}
                        <span className="text-foreground/40 ml-1">{companyAssets.length}</span>
                      </div>
                    </button>

                    {/* Endpoints list */}
                    {isExpanded && (
                      <div className="divide-y divide-border">
                        {companyAssets.map(asset => {
                          const protConfig = PROTECTION_CONFIG[asset.av_protection_status] || PROTECTION_CONFIG.unprotected;
                          const licConfig = LICENSE_CONFIG[asset.av_license_status] || LICENSE_CONFIG.inactive;
                          const ProtIcon = protConfig.icon;
                          return (
                            <div key={asset.id} className="flex items-center justify-between gap-3 px-4 py-3">
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${protConfig.className}`}>
                                  <ProtIcon className="w-3.5 h-3.5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold text-foreground truncate">{asset.hostname}</div>
                                  <div className="flex items-center gap-1.5 text-xs text-foreground/50 mt-0.5 flex-wrap">
                                    {activeSessions[asset.id] ? (
                                      <span className="px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium flex items-center gap-0.5" title={`Em uso por ${activeSessions[asset.id].username}`}>
                                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                                        {activeSessions[asset.id].username || "Em uso"}
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-400 font-medium flex items-center gap-0.5">
                                        <Activity className="w-2.5 h-2.5" /> Inativo
                                      </span>
                                    )}
                                    <span className={`px-1.5 py-0.5 rounded-full font-medium ${protConfig.className}`}>{protConfig.label}</span>
                                    {asset.av_is_isolated && (
                                      <span className="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium flex items-center gap-0.5">
                                        <ShieldBan className="w-2.5 h-2.5" /> Isolado
                                      </span>
                                    )}
                                    <span className={`px-1.5 py-0.5 rounded-full font-medium ${licConfig.className}`}>Licença: {licConfig.label}</span>
                                    {asset.av_threats_count > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 font-medium flex items-center gap-0.5">
                                        <Bug className="w-2.5 h-2.5" /> {asset.av_threats_count}
                                      </span>
                                    )}
                                    {asset.av_scan_in_progress && (
                                      <span
                                        className="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-medium flex items-center gap-0.5"
                                        title="Scan em andamento"
                                      >
                                        <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                                        Scaneando
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Action buttons */}
                              {canWrite && <div className="flex items-center gap-1.5 shrink-0">
                                {/* Change company dropdown */}
                                <div className="relative">
                                  <button
                                    onClick={() => setCompanyMenuAsset(companyMenuAsset === asset.id ? null : asset.id)}
                                    disabled={movingCompany === asset.id}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                                    title="Trocar empresa"
                                  >
                                    {movingCompany === asset.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Building2 className="w-3.5 h-3.5" />}
                                    <span className="hidden sm:inline">Empresa</span>
                                    <ChevronDown className="w-3 h-3" />
                                  </button>
                                  {companyMenuAsset === asset.id && (
                                    <>
                                      <div className="fixed inset-0 z-40" onClick={() => setCompanyMenuAsset(null)} />
                                      <div className="absolute right-0 top-full mt-1 z-50 w-64 bg-popover rounded-lg border border-border shadow-lg overflow-hidden max-h-72 flex flex-col">
                                        <div className="px-3 py-2 bg-secondary/50 border-b border-border shrink-0">
                                          <span className="text-xs font-semibold text-foreground/70 uppercase tracking-wide">Mover para Empresa</span>
                                        </div>
                                        <div className="overflow-y-auto">
                                          {clients.map(c => (
                                            <button
                                              key={c.id}
                                              onClick={() => handleMoveCompany(asset, c.id, c.name || c.company || "Sem Nome")}
                                              className={`w-full flex items-center gap-2 px-3 py-2 hover:bg-secondary/50 transition-colors text-left ${c.id === asset.client_id ? "bg-primary/5" : ""}`}
                                            >
                                              {c.id === asset.client_id && <CheckCircle className="w-3.5 h-3.5 text-primary shrink-0" />}
                                              <span className="text-xs font-medium text-foreground truncate">{c.name || c.company || "Sem Nome"}</span>
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                    </>
                                  )}
                                </div>

                                {/* Isolate/Restore button */}
                                {asset.av_is_isolated ? (
                                  <button
                                    onClick={() => handleRestoreFromIsolation(asset)}
                                    disabled={isolating === asset.id}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-green-500 text-xs font-medium text-green-600 hover:bg-green-50 transition-colors disabled:opacity-50"
                                    title="Restaurar endpoint da isolamento"
                                  >
                                    {isolating === asset.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                                    <span className="hidden sm:inline">Restaurar</span>
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleIsolate(asset)}
                                    disabled={isolating === asset.id}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-500 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                                    title="Isolar endpoint da rede"
                                  >
                                    {isolating === asset.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldBan className="w-3.5 h-3.5" />}
                                    <span className="hidden sm:inline">Isolar</span>
                                  </button>
                                )}

                                {/* Modules button */}
                                <button
                                  onClick={() => setModulesAsset(asset)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-primary hover:text-primary transition-colors"
                                  title="Controlar módulos"
                                >
                                  <Settings2 className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Módulos</span>
                                </button>

                                {/* Quarantine button */}
                                <button
                                  onClick={() => setQuarantineAsset(asset)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-primary hover:text-primary transition-colors"
                                  title="Ver quarentena"
                                >
                                  <FileWarning className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Quarentena</span>
                                </button>

                                {/* Scan dropdown */}
                                <div className="relative">
                                  <button
                                    onClick={() => setScanMenuAsset(scanMenuAsset === asset.id ? null : asset.id)}
                                    disabled={scanning === asset.id}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                                  >
                                    {scanning === asset.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanLine className="w-3.5 h-3.5" />}
                                    <span className="hidden sm:inline">Scan</span>
                                    <ChevronDown className="w-3 h-3" />
                                  </button>
                                  {scanMenuAsset === asset.id && (
                                    <>
                                      <div className="fixed inset-0 z-40" onClick={() => setScanMenuAsset(null)} />
                                      <div className="absolute right-0 top-full mt-1 z-50 w-48 bg-popover rounded-lg border border-border shadow-lg overflow-hidden">
                                        <button
                                          onClick={() => handleScan(asset, 1)}
                                          className="w-full flex items-center gap-2 px-3 py-2 hover:bg-secondary/50 transition-colors text-left"
                                        >
                                          <Zap className="w-3.5 h-3.5 text-primary shrink-0" />
                                          <div>
                                            <div className="text-xs font-semibold text-foreground">Scan Rápido</div>
                                            <div className="text-[10px] text-foreground/50">Verifica áreas críticas</div>
                                          </div>
                                        </button>
                                        <button
                                          onClick={() => handleScan(asset, 2)}
                                          className="w-full flex items-center gap-2 px-3 py-2 hover:bg-secondary/50 transition-colors text-left border-t border-border"
                                        >
                                          <ScanLine className="w-3.5 h-3.5 text-primary shrink-0" />
                                          <div>
                                            <div className="text-xs font-semibold text-foreground">Scan Completo</div>
                                            <div className="text-[10px] text-foreground/50">Verificação profunda do sistema</div>
                                          </div>
                                        </button>
                                      </div>
                                    </>
                                  )}
                                </div>

                                {/* Remove endpoint button */}
                                <button
                                  onClick={() => handleRemoveEndpoint(asset)}
                                  disabled={removing === asset.id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-red-500 hover:text-red-600 transition-colors disabled:opacity-50"
                                  title="Remover dispositivo do painel de segurança e do Bitdefender"
                                >
                                  {removing === asset.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                  <span className="hidden sm:inline">Remover</span>
                                </button>
                              </div>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Quarantine modal */}
      {quarantineAsset && (
        <QuarantineModal asset={quarantineAsset} onClose={() => setQuarantineAsset(null)} />
      )}

      {/* Modules modal */}
      {modulesAsset && (
        <ModulesModal asset={modulesAsset} onClose={() => setModulesAsset(null)} />
      )}
    </div>
  );
}