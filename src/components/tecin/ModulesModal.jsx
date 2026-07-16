import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import {
  X, Loader2, Shield, Settings2, AlertTriangle, ToggleLeft, ToggleRight,
  Lock, ChevronDown, Check
} from "lucide-react";
import { toast } from "@/components/ui/use-toast";

const MODULE_LABELS = {
  antimalware: { label: "Antimalware", desc: "Proteção em tempo real contra malware" },
  firewall: { label: "Firewall", desc: "Bloqueia conexões não autorizadas" },
  advancedThreatControl: { label: "Advanced Threat Control", desc: "Detecção avançada de ameaças" },
  advancedAntiExploit: { label: "Advanced Anti-Exploit", desc: "Proteção contra exploits" },
  antiTampering: { label: "Anti-Tampering", desc: "Proteção contra adulteração" },
  hyperDetect: { label: "Hyper Detect", desc: "Detecção proativa de ameaças" },
  networkAttackDefense: { label: "Network Attack Defense", desc: "Defesa contra ataques de rede" },
  antiphishing: { label: "Anti-Phishing", desc: "Bloqueia sites de phishing" },
  trafficScan: { label: "Web Traffic Scan", desc: "Escaneamento de tráfego web" },
  contentControl: { label: "Content Control", desc: "Controle de acesso a conteúdo" },
  deviceControl: { label: "Device Control", desc: "Controle de dispositivos USB" },
  edrSensor: { label: "EDR Sensor", desc: "Sensor de detecção e resposta" },
  encryption: { label: "Criptografia", desc: "Criptografia de disco completo" },
  sandboxAnalyzer: { label: "Sandbox Analyzer", desc: "Análise em sandbox" },
  applicationControl: { label: "Application Control", desc: "Controle de aplicativos" },
  userControl: { label: "User Control", desc: "Controle de usuários" },
  powerUser: { label: "Power User", desc: "Modo usuário avançado" },
  remoteEnginesScanning: { label: "Remote Engines", desc: "Escaneamento remoto" },
  riskManagement: { label: "Risk Management", desc: "Gestão de riscos" },
};

// Modules that can be toggled via setPolicyModulesState API
const TOGGLEABLE = new Set([
  "antimalware", "firewall", "advancedThreatControl", "advancedAntiExploit",
  "antiTampering", "hyperDetect", "networkAttackDefense", "antiphishing",
  "trafficScan", "contentControl"
]);

const TOGGLEABLE_ORDER = [
  "antimalware", "advancedThreatControl", "advancedAntiExploit", "antiTampering",
  "hyperDetect", "firewall", "networkAttackDefense", "antiphishing", "trafficScan",
  "contentControl"
];

const READONLY_ORDER = [
  "deviceControl", "edrSensor", "encryption", "sandboxAnalyzer",
  "applicationControl", "userControl", "powerUser", "remoteEnginesScanning", "riskManagement"
];

export default function ModulesModal({ asset, onClose }) {
  const [data, setData] = useState(null);
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(null);
  const [showPolicyMenu, setShowPolicyMenu] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const loadModules = useCallback(async () => {
    if (!asset?.av_endpoint_id) return;
    setLoading(true);
    try {
      const [modulesRes, policiesRes] = await Promise.all([
        base44.functions.invoke("bitdefenderApi", {
          action: "getEndpointModules",
          params: { endpointId: asset.av_endpoint_id }
        }),
        base44.functions.invoke("bitdefenderApi", {
          action: "getPoliciesList",
          params: { perPage: 100 }
        })
      ]);
      if (modulesRes.data?.success) {
        setData(modulesRes.data.data);
      } else {
        toast({ title: "Erro ao buscar módulos", description: modulesRes.data?.error, variant: "destructive" });
      }
      if (policiesRes.data?.success) {
        setPolicies(policiesRes.data.data?.items || []);
      } else {
        toast({ title: "Erro ao buscar políticas", description: policiesRes.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [asset]);

  useEffect(() => {
    if (asset) loadModules();
  }, [asset, loadModules]);

  const isDefaultPolicy = (data?.policy?.name || "").toLowerCase().includes("default") || data?.policy?.id === "5121da426803fa2d0e000017";
  const lastScan = data?.lastSuccessfulScan;

  const handleToggle = async (moduleKey, currentValue) => {
    const policyId = data?.policy?.id;
    if (!policyId) return;

    if (isDefaultPolicy) {
      toast({
        title: "Política não editável",
        description: "A política padrão do GravityZone não pode ser modificada via API. Atribua uma política da TEC.IN MSP ao endpoint primeiro.",
        variant: "destructive"
      });
      return;
    }

    setToggling(moduleKey);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "setModuleState",
        params: {
          policyId,
          moduleKey,
          enabled: !currentValue
        }
      });
      if (res.data?.success) {
        toast({
          title: `Módulo ${!currentValue ? "ativado" : "desativado"}`,
          description: `${MODULE_LABELS[moduleKey]?.label || moduleKey} — aguarde a aplicação no endpoint.`
        });
        // Update local state
        setData(prev => ({
          ...prev,
          modules: { ...prev.modules, [moduleKey]: !currentValue }
        }));
      } else {
        toast({ title: "Erro ao alterar módulo", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setToggling(null);
    }
  };

  const handleAssignPolicy = async (policyId, policyName) => {
    setShowPolicyMenu(false);
    setAssigning(true);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "assignPolicy",
        params: {
          targetIds: [asset.av_endpoint_id],
          policyId
        }
      });
      if (res.data?.success) {
        toast({ title: "Política atribuída", description: `${policyName} — aguarde a aplicação no endpoint.` });
        loadModules();
      } else {
        toast({ title: "Erro ao atribuir política", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setAssigning(false);
    }
  };

  if (!asset) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-card rounded-xl border border-border shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-primary" />
            <div>
              <h3 className="text-sm font-heading font-bold text-foreground">Módulos — {asset.hostname}</h3>
              <p className="text-xs text-foreground/50">Controle de módulos do Bitdefender</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-md hover:bg-secondary transition-colors">
            <X className="w-5 h-5 text-foreground/50" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : !data ? (
            <div className="text-center py-12">
              <Shield className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
              <p className="text-sm text-foreground/50">Não foi possível carregar os módulos.</p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Policy info */}
              <div className="rounded-lg border border-border p-4 bg-secondary/30">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-foreground/60 uppercase tracking-wide mb-1">Política Atual</div>
                    <div className="text-sm font-bold text-foreground truncate">{data.policy?.name || "—"}</div>
                    {isDefaultPolicy && (
                      <div className="flex items-start gap-1.5 mt-1.5 text-xs text-amber-600">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>Política padrão do GravityZone — não pode ser modificada via API. Use "Trocar Política" para atribuir uma política da TEC.IN MSP.</span>
                      </div>
                    )}
                    {lastScan && (
                      <div className="text-xs text-foreground/40 mt-1">
                        Último scan: {lastScan.name} — {new Date(lastScan.date).toLocaleString("pt-BR")}
                      </div>
                    )}
                  </div>
                  {/* Policy assignment dropdown */}
                  <div className="relative shrink-0">
                    <button
                      onClick={() => setShowPolicyMenu(v => !v)}
                      disabled={assigning}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                    >
                      {assigning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      Trocar Política
                    </button>
                    {showPolicyMenu && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setShowPolicyMenu(false)} />
                        <div className="absolute right-0 top-full mt-1 z-50 w-72 bg-popover rounded-lg border border-border shadow-lg overflow-hidden">
                          <div className="px-3 py-2 bg-secondary/50 border-b border-border">
                            <span className="text-xs font-semibold text-foreground/70 uppercase tracking-wide">Políticas Disponíveis</span>
                          </div>
                          {policies.length === 0 ? (
                            <div className="px-3 py-4 text-xs text-foreground/50 text-center">
                              Nenhuma política disponível.
                            </div>
                          ) : policies.map(pol => (
                            <button
                              key={pol.id}
                              onClick={() => handleAssignPolicy(pol.id, pol.name)}
                              className={`w-full flex items-center gap-2 px-3 py-2 hover:bg-secondary/50 transition-colors text-left ${pol.id === data.policy?.id ? "bg-primary/5" : ""}`}
                            >
                              {pol.id === data.policy?.id && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-foreground truncate">{pol.name}</div>
                                {pol.companyName && (
                                  <div className="text-[10px] text-foreground/50 truncate">{pol.companyName}</div>
                                )}
                              </div>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Toggleable modules */}
              <div>
                <h4 className="text-xs font-bold text-foreground/60 uppercase tracking-wide mb-2">Módulos Controláveis</h4>
                <div className="space-y-1.5">
                  {TOGGLEABLE_ORDER.map(key => {
                    const info = MODULE_LABELS[key];
                    if (!info) return null;
                    const value = data.modules?.[key];
                    const isLoading = toggling === key;
                    return (
                      <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-foreground">{info.label}</div>
                          <div className="text-xs text-foreground/50">{info.desc}</div>
                        </div>
                        <button
                          onClick={() => handleToggle(key, value)}
                          disabled={isLoading || isDefaultPolicy}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors disabled:opacity-50 ${
                            value
                              ? "bg-green-100 text-green-700 hover:bg-green-200"
                              : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                          }`}
                          title={isDefaultPolicy ? "Troque a política para habilitar edição" : undefined}
                        >
                          {isLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : value ? (
                            <ToggleRight className="w-4 h-4" />
                          ) : (
                            <ToggleLeft className="w-4 h-4" />
                          )}
                          {value ? "Ativo" : "Inativo"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Read-only modules */}
              <div>
                <h4 className="text-xs font-bold text-foreground/60 uppercase tracking-wide mb-2">Outros Módulos</h4>
                <div className="grid grid-cols-2 gap-1.5">
                  {READONLY_ORDER.map(key => {
                    const info = MODULE_LABELS[key];
                    if (!info) return null;
                    const value = data.modules?.[key];
                    return (
                      <div key={key} className="flex items-center gap-2 rounded-lg border border-border p-2.5">
                        <Lock className="w-3 h-3 text-foreground/30 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-foreground truncate">{info.label}</div>
                        </div>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${value ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-400"}`}>
                          {value ? "Ativo" : "Inativo"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}