import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import RemoteAccessButton from "@/components/tecin/RemoteAccessButton";
import AssetActivityPanel from "@/components/tecin/AssetActivityPanel";
import AssetTaskManager from "@/components/tecin/AssetTaskManager";
import RemoteCommandPanel from "@/components/tecin/RemoteCommandPanel";
import UserBlockSchedulePanel from "@/components/tecin/UserBlockSchedulePanel";
import { useAuth } from "@/lib/AuthContext";
import { usePermission } from "@/hooks/usePermission";
import { toast } from "@/components/ui/use-toast";
import { formatDateTime } from "@/utils/formatDate";
import { getEffectiveAssetStatus } from "@/utils/assetStatus";
import { X, Loader2, Wrench, Pencil, Download, Cpu, HardDrive, MemoryStick, MapPin, Calendar, Tag, Network, Monitor, Server, Laptop, Shield, Printer, Wifi, Box, Clock, CheckCircle2, AlertCircle, Plus, User, Link2, ChevronDown, ChevronRight, Package, RefreshCw, Trash2, Layers, Maximize2, Minimize2 } from "lucide-react";

const TYPE_ICONS = {
  "Servidor": Server,
  "Workstation": Monitor,
  "Notebook": Laptop,
  "Switch": Network,
  "Roteador": Wifi,
  "Firewall": Shield,
  "NAS": HardDrive,
  "Impressora": Printer,
  "Outro": Box,
};

const STATUS_CONFIG = {
  online: { label: "Online", className: "bg-green-100 text-green-700" },
  offline: { label: "Offline", className: "bg-slate-100 text-slate-600" },
  warning: { label: "Atenção", className: "bg-amber-100 text-amber-700" },
};

const MAINT_STATUS_CONFIG = {
  scheduled: { label: "Agendada", className: "bg-blue-100 text-blue-700", icon: Clock },
  in_progress: { label: "Em andamento", className: "bg-amber-100 text-amber-700", icon: Loader2 },
  completed: { label: "Concluída", className: "bg-green-100 text-green-700", icon: CheckCircle2 },
};

function isWarrantyExpiring(warrantyStr) {
  if (!warrantyStr) return null;
  const expiry = new Date(warrantyStr + "T00:00:00Z");
  if (isNaN(expiry.getTime())) return null;
  const now = new Date();
  const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return "expired";
  if (diffDays <= 30) return "expiring";
  return "ok";
}

export default function AssetDetailPanel({ asset, client, isAdmin, onEdit, onAddMaintenance, onGenerateAgent, generatingAgent, onClose }) {
  const [maintenances, setMaintenances] = useState([]);
  const [loadingMaint, setLoadingMaint] = useState(true);
  const [showPrograms, setShowPrograms] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [uninstalling, setUninstalling] = useState(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [statusNow, setStatusNow] = useState(() => Date.now());
  const { can } = usePermission();
  const canAgent = can("agent.use");

  useEffect(() => {
    const interval = setInterval(() => setStatusNow(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const loadMaintenances = async () => {
      try {
        const list = await base44.entities.AssetMaintenance.filter(
          { asset_id: asset.id },
          "-performed_date",
          200
        );
        setMaintenances(list);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingMaint(false);
      }
    };
    loadMaintenances();
    const unsub = base44.entities.AssetMaintenance.subscribe(() => loadMaintenances());
    return unsub;
  }, [asset.id]);

  const handleRefreshNow = async () => {
    setRefreshing(true);
    try {
      await base44.entities.Asset.update(asset.id, { refresh_requested: true });
      toast({ title: "Atualização solicitada", description: "Se o agente estiver conectado, os dados serão atualizados em até 1 minuto." });
    } catch (err) {
      toast({ title: "Erro", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setRefreshing(false);
    }
  };

  const handleRemoveAgent = async () => {
    if (!window.confirm("Remover o agente deste ativo? O agente será desinstalado da máquina quando estiver online e o registro será excluído.")) return;
    setRemoving(true);
    try {
      await base44.entities.Asset.update(asset.id, { removal_requested: true });
      toast({ title: "Remoção solicitada", description: "O agente será desinstalado automaticamente quando a máquina ficar online." });
      onClose();
    } catch (err) {
      toast({ title: "Erro", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setRemoving(false);
    }
  };

  const handleUninstall = async (programName) => {
    if (!window.confirm(`Solicitar desinstalação oculta de "${programName}"? O agente irá remover o programa na próxima verificação (até 10 minutos).`)) return;
    setUninstalling(programName);
    try {
      const current = asset.pending_uninstalls || [];
      if (current.some((p) => (p.name || p) === programName)) {
        toast({ title: "Já solicitado", description: `A desinstalação de "${programName}" já está na fila aguardando o agente.` });
        return;
      }
      await base44.entities.Asset.update(asset.id, {
        pending_uninstalls: [...current, { name: programName, requested_at: new Date().toISOString() }]
      });
      toast({ title: "Desinstalação solicitada", description: `O agente irá remover "${programName}" na próxima verificação.` });
    } catch (err) {
      toast({ title: "Erro", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setUninstalling(null);
    }
  };

  const effStatus = getEffectiveAssetStatus(asset, statusNow);
  const TypeIcon = TYPE_ICONS[asset.asset_type] || Box;
  const warrantyStatus = isWarrantyExpiring(asset.warranty_expiration);

  const DetailRow = ({ icon: Icon, label, value }) => (
    <div className="flex items-center gap-2.5 py-1.5">
      <Icon className="w-4 h-4 text-foreground/40 shrink-0" />
      <span className="text-xs text-foreground/50 w-32 shrink-0">{label}</span>
      <span className="text-sm text-foreground font-medium truncate">{value || "—"}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-foreground/40 backdrop-blur-sm" onClick={onClose}>
      <div className={`w-full ${isExpanded ? "sm:max-w-5xl" : "sm:max-w-xl"} bg-card h-full overflow-y-auto shadow-2xl flex flex-col transition-all duration-300`} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="sticky top-0 z-10 bg-card border-b border-border p-5 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <TypeIcon className="w-5 h-5 text-primary" />
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-heading font-bold text-foreground truncate">{asset.hostname}</h3>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_CONFIG[effStatus]?.className}`}>
                    {STATUS_CONFIG[effStatus]?.label}
                  </span>
                  <span className="text-xs text-foreground/50">{asset.asset_type}</span>
                  {asset.registered_by_agent && (
                    <span className="text-xs px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">Agente</span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsExpanded(current => !current)}
                className="hidden sm:inline-flex p-2 rounded-md hover:bg-secondary transition-colors"
                title={isExpanded ? "Recolher painel" : "Expandir painel"}
                aria-label={isExpanded ? "Recolher painel de detalhes" : "Expandir painel de detalhes"}
                aria-pressed={isExpanded}
              >
                {isExpanded ? <Minimize2 className="w-5 h-5 text-foreground/50" /> : <Maximize2 className="w-5 h-5 text-foreground/50" />}
              </button>
              <button type="button" onClick={onClose} className="p-2 rounded-md hover:bg-secondary transition-colors">
                <X className="w-5 h-5 text-foreground/50" />
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 p-5 space-y-6">
          {/* Details */}
          <div>
            <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider mb-3">Informações</h4>
            <div className="rounded-lg border border-border divide-y divide-border">
              <div className="px-3 py-1">
                <DetailRow icon={Tag} label="Empresa" value={client?.name} />
                <DetailRow icon={Monitor} label="Sistema" value={asset.operating_system} />
                <DetailRow icon={Network} label="IP Local" value={asset.ip_local} />
              </div>
              <div className="px-3 py-1">
                <DetailRow icon={Cpu} label="Processador" value={asset.cpu} />
                <DetailRow icon={MemoryStick} label="Memória RAM" value={asset.ram} />
                <DetailRow icon={HardDrive} label="Armazenamento" value={asset.disk} />
              </div>
              <div className="px-3 py-1">
                <DetailRow icon={Tag} label="Fabricante" value={asset.manufacturer} />
                <DetailRow icon={Tag} label="Modelo" value={asset.model} />
                <DetailRow icon={Tag} label="N° de Série" value={asset.serial_number} />
                <DetailRow icon={MapPin} label="Localização" value={asset.location} />
                <DetailRow icon={Calendar} label="Garantia" value={asset.warranty_expiration ? new Date(asset.warranty_expiration + "T00:00:00Z").toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—"} />
              </div>
              <div className="px-3 py-1">
                <DetailRow icon={User} label="Usuário Windows" value={asset.logged_in_user} />
                <DetailRow icon={Link2} label="Usuário do Painel" value={asset.linked_user_email} />
                {asset.public_ip && (
                  <DetailRow icon={Network} label="IP Público" value={asset.public_ip} />
                )}
                {asset.geo_city && (
                  <DetailRow icon={MapPin} label="Geo-localização" value={`${asset.geo_city}${asset.geo_region ? ", " + asset.geo_region : ""}${asset.geo_country ? " — " + asset.geo_country : ""}`} />
                )}
                {asset.last_seen_at && (
                  <DetailRow icon={Clock} label="Visto por último" value={formatDateTime(asset.last_seen_at)} />
                )}
              </div>
            </div>
            {warrantyStatus === "expired" && (
              <div className="flex items-center gap-1.5 mt-2 text-xs text-destructive font-semibold">
                <AlertCircle className="w-3.5 h-3.5" /> Garantia expirada
              </div>
            )}
            {warrantyStatus === "expiring" && (
              <div className="flex items-center gap-1.5 mt-2 text-xs text-amber-600 font-semibold">
                <AlertCircle className="w-3.5 h-3.5" /> Garantia expira em até 30 dias
              </div>
            )}
            {asset.agent_version && (
              <div className="mt-2">
                <DetailRow icon={Cpu} label="Versão Agente" value={asset.agent_version} />
                {asset.agent_version && asset.agent_version < "3.13.0" && (
                  <div className="flex items-center gap-1.5 mt-1.5 text-xs text-amber-600 font-semibold bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Versão desatualizada — o auto-update não funciona nesta versão. Clique em "Gerar Agente" e reinstale na máquina.</span>
                  </div>
                )}
              </div>
            )}
            {(asset.is_virtual_machine || (Array.isArray(asset.virtualization_software) && asset.virtualization_software.length > 0)) && (
              <div className="mt-2">
                <DetailRow icon={Layers} label="Virtualização" value={asset.is_virtual_machine ? `Máquina Virtual (${asset.vm_hypervisor || "hipervisor desconhecido"})` : "Máquina física"} />
                {Array.isArray(asset.virtualization_software) && asset.virtualization_software.length > 0 && (
                  <div className="flex items-start gap-1.5 mt-1.5 text-xs text-purple-700 font-medium bg-purple-50 border border-purple-200 rounded-md px-2.5 py-1.5">
                    <Layers className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Software de virtualização instalado: {asset.virtualization_software.join(", ")}</span>
                  </div>
                )}
              </div>
            )}
            {asset.notes && (
              <div className="mt-3 p-3 rounded-lg bg-secondary/30 border border-border">
                <p className="text-xs text-foreground/50 mb-1">Observações</p>
                <p className="text-sm text-foreground whitespace-pre-wrap">{asset.notes}</p>
              </div>
            )}
          </div>

          {/* Remote Access */}
          {canAgent && <RemoteAccessButton asset={asset} />}

          {/* Activity & Monitoring */}
          {asset.registered_by_agent && (
            <AssetActivityPanel asset={asset} isAdmin={isAdmin} />
          )}

          {/* Remote Task Manager - apenas admin */}
          {asset.registered_by_agent && isAdmin && (
            <AssetTaskManager asset={asset} isAdmin={isAdmin} />
          )}

          {/* Remote Command Panel */}
          {asset.registered_by_agent && canAgent && (
            <RemoteCommandPanel asset={asset} canAgent={canAgent} />
          )}

          {/* User Block Schedule Panel - apenas admin */}
          {asset.registered_by_agent && isAdmin && (
            <UserBlockSchedulePanel asset={asset} isAdmin={isAdmin} />
          )}

          {/* RAM Modules */}
          {asset.ram_modules && asset.ram_modules.length > 0 && (
            <div>
              <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider mb-3">Memória RAM ({asset.ram_modules.length} módulos)</h4>
              <div className="space-y-2">
                {asset.ram_modules.map((mod, idx) => (
                  <div key={idx} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <MemoryStick className="w-4 h-4 text-foreground/40 shrink-0" />
                        <span className="text-sm font-medium text-foreground">{mod.bank || "Módulo"}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {mod.type && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">{mod.type}</span>
                        )}
                        {mod.form_factor && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">{mod.form_factor}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground/60">
                      <span className="font-medium text-foreground/80">{mod.capacity_gb} GB</span>
                      {mod.speed_mhz && <span>{mod.speed_mhz} MHz</span>}
                      {mod.manufacturer && <span>{mod.manufacturer}</span>}
                      {mod.part_number && <span className="font-mono-tech">{mod.part_number}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Disks */}
          {asset.disks && asset.disks.length > 0 && (
            <div>
              <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider mb-3">Discos ({asset.disks.length})</h4>
              <div className="space-y-2">
                {asset.disks.map((disk, idx) => (
                  <div key={idx} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <HardDrive className="w-4 h-4 text-foreground/40 shrink-0" />
                        <span className="text-sm font-medium text-foreground">{disk.name}</span>
                        {disk.label && <span className="text-xs text-foreground/40">({disk.label})</span>}
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${disk.type === 'NVMe' ? 'bg-purple-100 text-purple-700' : disk.type === 'SSD' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                        {disk.type || 'HD'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-secondary overflow-hidden">
                        <div className={`h-full rounded-full ${disk.used_pct > 90 ? 'bg-destructive' : disk.used_pct > 75 ? 'bg-amber-500' : 'bg-green-500'}`} style={{ width: `${disk.used_pct}%` }} />
                      </div>
                      <span className="text-xs text-foreground/60 shrink-0 font-mono-tech">{disk.used_pct}%</span>
                    </div>
                    <p className="text-xs text-foreground/50 mt-1">{disk.free_gb} GB livre de {disk.total_gb} GB</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Network Adapters */}
          {asset.network_adapters && asset.network_adapters.length > 0 && (
            <div>
              <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider mb-3">Placas de Rede ({asset.network_adapters.length})</h4>
              <div className="space-y-1.5">
                {asset.network_adapters.map((adapter, idx) => (
                  <div key={idx} className="rounded-lg border border-border p-2.5">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-medium text-foreground truncate">{adapter.name || "—"}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${adapter.status === "Up" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}`}>
                        {adapter.status || "—"}
                      </span>
                    </div>
                    {adapter.description && <p className="text-xs text-foreground/50 mb-1">{adapter.description}</p>}
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-foreground/60">
                      {adapter.ip_address && <span className="font-mono-tech">IP: {adapter.ip_address}</span>}
                      {adapter.mac_address && <span className="font-mono-tech">MAC: {adapter.mac_address}</span>}
                      {adapter.link_speed && <span>{adapter.link_speed}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Installed Programs */}
          {asset.installed_programs && asset.installed_programs.length > 0 && (
            <div>
              <button
                onClick={() => setShowPrograms(!showPrograms)}
                className="flex items-center justify-between w-full mb-3"
              >
                <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5" />
                  Programas Instalados ({asset.installed_programs.length})
                </h4>
                {showPrograms ? <ChevronDown className="w-4 h-4 text-foreground/40" /> : <ChevronRight className="w-4 h-4 text-foreground/40" />}
              </button>
              {showPrograms && (
                <div className="max-h-64 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                  {asset.installed_programs.map((prog, idx) => (
                    <div key={idx} className="px-3 py-1.5 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="text-sm text-foreground truncate block">{prog.name}</span>
                        {prog.publisher && <span className="text-xs text-foreground/40">{prog.publisher}</span>}
                      </div>
                      {prog.version && <span className="text-xs font-mono-tech text-foreground/50 shrink-0">{prog.version}</span>}
                      {isAdmin && (
                        <button
                          onClick={() => handleUninstall(prog.name)}
                          disabled={uninstalling === prog.name}
                          className="p-1 rounded-md hover:bg-destructive/10 text-foreground/40 hover:text-destructive transition-colors shrink-0 disabled:opacity-50"
                          title="Desinstalar oculto"
                        >
                          {uninstalling === prog.name ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Maintenance History */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider">Histórico de Manutenções</h4>
              {isAdmin && (
                <button
                  onClick={onAddMaintenance}
                  className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border border-border text-foreground/70 hover:border-primary hover:text-primary font-medium transition-colors"
                >
                  <Plus className="w-3 h-3" /> Registrar
                </button>
              )}
            </div>
            {loadingMaint ? (
              <div className="text-center py-4 text-sm text-foreground/40">
                <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1" />
              </div>
            ) : maintenances.length === 0 ? (
              <p className="text-sm text-foreground/40 text-center py-4">Nenhuma manutenção registrada.</p>
            ) : (
              <div className="space-y-2">
                {maintenances.map(m => {
                  const MaintIcon = MAINT_STATUS_CONFIG[m.status]?.icon || Clock;
                  return (
                    <div key={m.id} className="rounded-lg border border-border p-3">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <Wrench className="w-3.5 h-3.5 text-foreground/40 shrink-0" />
                          <span className="text-sm font-medium text-foreground truncate">{m.maintenance_type}</span>
                        </div>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${MAINT_STATUS_CONFIG[m.status]?.className}`}>
                          {MAINT_STATUS_CONFIG[m.status]?.label}
                        </span>
                      </div>
                      <p className="text-sm text-foreground/70 mb-1">{m.description}</p>
                      <div className="flex items-center gap-3 text-xs text-foreground/40">
                        {m.performed_date && (
                          <span>{new Date(m.performed_date + "T00:00:00Z").toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span>
                        )}
                        {m.technician && <span>· {m.technician}</span>}
                        {m.cost != null && <span>· R$ {Number(m.cost).toFixed(2)}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer actions (admin) */}
        {isAdmin && (
          <div className="sticky bottom-0 bg-card border-t border-border p-4 flex justify-end gap-2 shrink-0 flex-wrap">
            <button
              onClick={onEdit}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md border border-border text-sm text-foreground/70 hover:border-primary hover:text-primary font-medium transition-colors"
            >
              <Pencil className="w-4 h-4" /> Editar
            </button>
            <button
              onClick={onGenerateAgent}
              disabled={generatingAgent}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {generatingAgent ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Gerar Agente
            </button>
            {asset.registered_by_agent && (
              <button
                onClick={handleRefreshNow}
                disabled={refreshing}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md border border-primary text-primary text-sm font-semibold hover:bg-primary/10 transition-colors disabled:opacity-50"
                title="Solicita atualização imediata dos dados pelo agente"
              >
                {refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Atualizar
              </button>
            )}
            {asset.registered_by_agent && (
              <button
                onClick={handleRemoveAgent}
                disabled={removing}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md border border-destructive text-destructive text-sm font-semibold hover:bg-destructive/10 transition-colors disabled:opacity-50"
                title="Remove o agente da máquina e exclui o registro"
              >
                {removing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                Remover
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}