import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Shield, ShieldAlert, ShieldOff, RefreshCw, ScanLine, Loader2, Bug, CheckCircle, AlertTriangle, XCircle, Download, Monitor, ChevronDown, FileArchive } from "lucide-react";
import { toast } from "@/components/ui/use-toast";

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
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [scanning, setScanning] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [installLinks, setInstallLinks] = useState(null);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);

  const loadAssets = useCallback(async () => {
    try {
      const data = await base44.entities.Asset.list("-av_last_sync", 500);
      setAssets(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAssets(); }, [loadAssets]);

  useEffect(() => {
    const unsubscribe = base44.entities.Asset.subscribe(() => { loadAssets(); });
    return unsubscribe;
  }, [loadAssets]);

  const avAssets = assets.filter(a => a.av_endpoint_id);
  const protectedCount = avAssets.filter(a => a.av_protection_status === "protected").length;
  const atRiskCount = avAssets.filter(a => a.av_protection_status === "at_risk").length;
  const unprotectedCount = avAssets.filter(a => a.av_protection_status === "unprotected").length;
  const totalThreats = avAssets.reduce((sum, a) => sum + (a.av_threats_count || 0), 0);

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

  const handleScan = async (asset) => {
    if (!asset.av_endpoint_id) return;
    setScanning(asset.id);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "triggerScan",
        params: { endpointIds: [asset.av_endpoint_id], scanType: 1 }
      });
      if (res.data?.success) {
        toast({ title: "Scan iniciado", description: `Scan solicitado para ${asset.hostname}.` });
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

  const summaryCards = [
    { label: "Protegidos", value: protectedCount, icon: Shield, className: "bg-green-50 text-green-700 border-green-200" },
    { label: "Em Risco", value: atRiskCount, icon: ShieldAlert, className: "bg-amber-50 text-amber-700 border-amber-200" },
    { label: "Desprotegidos", value: unprotectedCount, icon: ShieldOff, className: "bg-red-50 text-red-700 border-red-200" },
    { label: "Ameaças Ativas", value: totalThreats, icon: Bug, className: "bg-red-50 text-red-700 border-red-200" },
  ];

  return (
    <div className="bg-white rounded-xl border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// SEGURANÇA BITDEFENDER</div>
          <h2 className="text-xl font-heading font-bold text-foreground">Proteção de Endpoints</h2>
        </div>
        <div className="flex items-center gap-2">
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
                <div className="absolute right-0 top-full mt-1 z-50 w-72 bg-white rounded-lg border border-border shadow-lg overflow-hidden">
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
          <button
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            {syncing ? "Sincronizando..." : "Sincronizar"}
          </button>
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
            <h3 className="text-sm font-heading font-bold text-foreground">Endpoints Monitorados</h3>
            <span className="text-xs text-foreground/50">{avAssets.length} de {assets.length} ativos</span>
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
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {avAssets.map(asset => {
                const protConfig = PROTECTION_CONFIG[asset.av_protection_status] || PROTECTION_CONFIG.unprotected;
                const licConfig = LICENSE_CONFIG[asset.av_license_status] || LICENSE_CONFIG.inactive;
                const ProtIcon = protConfig.icon;
                return (
                  <div key={asset.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${protConfig.className}`}>
                        <ProtIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-foreground truncate">{asset.hostname}</div>
                        <div className="flex items-center gap-2 text-xs text-foreground/50 mt-0.5">
                          <span className={`px-1.5 py-0.5 rounded-full font-medium ${protConfig.className}`}>{protConfig.label}</span>
                          <span className={`px-1.5 py-0.5 rounded-full font-medium ${licConfig.className}`}>Licença: {licConfig.label}</span>
                          {asset.av_threats_count > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 font-medium flex items-center gap-0.5">
                              <Bug className="w-2.5 h-2.5" /> {asset.av_threats_count}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleScan(asset)}
                      disabled={scanning === asset.id}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-primary hover:text-primary transition-colors disabled:opacity-50 shrink-0"
                    >
                      {scanning === asset.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ScanLine className="w-3 h-3" />}
                      Scan
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}