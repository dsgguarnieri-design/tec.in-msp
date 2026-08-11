import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { formatDateTime } from "@/utils/formatDate";
import {
  Plus, Loader2, Server, Monitor, Laptop, Network, Wifi, Shield,
  HardDrive, Printer, Box, Search, Download, Cpu, AlertTriangle,
  CheckCircle2, Bot, Filter, ChevronLeft, ChevronRight, FileText, Layers, Tag,
  ArrowUp, ArrowDown, ArrowUpDown, CalendarClock, RefreshCw
} from "lucide-react";
import AssetForm from "@/components/tecin/AssetForm";
import AssetMaintenanceForm from "@/components/tecin/AssetMaintenanceForm";
import AssetDetailPanel from "@/components/tecin/AssetDetailPanel";
import AssetReportModal from "@/components/tecin/AssetReportModal";
import PatchPolicyManager from "@/components/tecin/PatchPolicyManager";
import AgentUpdateManager from "@/components/tecin/AgentUpdateManager";
import UnderConstruction from "@/components/tecin/UnderConstruction";
import { exportToCSV } from "@/utils/exportCSV";
import { getEffectiveAssetStatus } from "@/utils/assetStatus";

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
  online: { label: "Online", className: "bg-green-100 text-green-700", dot: "bg-green-500" },
  offline: { label: "Offline", className: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
  warning: { label: "Atenção", className: "bg-amber-100 text-amber-700", dot: "bg-amber-500" },
};

const ASSET_TYPES = ["Servidor", "Workstation", "Notebook", "Switch", "Roteador", "Firewall", "NAS", "Impressora", "Outro"];

const LATEST_AGENT_VERSION = "4.9.9.1";

function isAgentOutdated(version) {
  const parseVersion = (value) => String(value || "")
    .trim()
    .replace(/^v/i, "")
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
  const current = parseVersion(version);
  const latest = parseVersion(LATEST_AGENT_VERSION);
  const length = Math.max(current.length, latest.length);

  for (let index = 0; index < length; index += 1) {
    const currentPart = current[index] || 0;
    const latestPart = latest[index] || 0;
    if (currentPart < latestPart) return true;
    if (currentPart > latestPart) return false;
  }
  return false;
}

function isWarrantyAlert(warrantyStr) {
  if (!warrantyStr) return false;
  const expiry = new Date(warrantyStr + "T00:00:00Z");
  if (isNaN(expiry.getTime())) return false;
  const diffDays = Math.ceil((expiry.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return diffDays <= 30;
}

export default function Ativos() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isGestor = user?.role === "gestor";
  const canAccess = isAdmin || isGestor;

  const [assets, setAssets] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ client_id: "", asset_type: "", status: "", vm_filter: "", search: "" });
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);
  const [showMaintenance, setShowMaintenance] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showPatchPolicies, setShowPatchPolicies] = useState(false);
  const [showAgentUpdates, setShowAgentUpdates] = useState(false);
  const [generatingAgent, setGeneratingAgent] = useState(false);
  const [generatingKaspersky, setGeneratingKaspersky] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [sortBy, setSortBy] = useState("hostname");
  const [sortDir, setSortDir] = useState("asc");
  const [statusNow, setStatusNow] = useState(() => Date.now());
  const pageSize = 15;

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortDir(prev => prev === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortDir("asc");
    }
    setCurrentPage(0);
  };

  const loadAll = useCallback(async () => {
    try {
      const [assetList, clientList] = await Promise.all([
        base44.entities.Asset.list("-updated_date", 500),
        base44.entities.Client.list("-updated_date", 200),
      ]);
      setAssets(assetList);
      setClients(clientList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    const unsub = base44.entities.Asset.subscribe(() => loadAll());
    const interval = setInterval(() => setStatusNow(Date.now()), 30000);
    return () => { unsub(); clearInterval(interval); };
  }, [loadAll]);

  const clientMap = useMemo(() => {
    const map = {};
    clients.forEach(c => { map[c.id] = c; });
    return map;
  }, [clients]);

  const filtered = useMemo(() => {
    return assets.filter(a => {
      if (filters.client_id && a.client_id !== filters.client_id) return false;
      if (filters.asset_type && a.asset_type !== filters.asset_type) return false;
      if (filters.status && getEffectiveAssetStatus(a, statusNow) !== filters.status) return false;
      if (filters.vm_filter === "is_vm" && !a.is_virtual_machine) return false;
      if (filters.vm_filter === "has_vm_sw" && !(Array.isArray(a.virtualization_software) && a.virtualization_software.length > 0)) return false;
      if (filters.vm_filter === "physical" && a.is_virtual_machine) return false;
      if (filters.search) {
        const q = filters.search.toLowerCase();
        const matches =
          (a.hostname || "").toLowerCase().includes(q) ||
          (a.ip_local || "").toLowerCase().includes(q) ||
          (a.operating_system || "").toLowerCase().includes(q) ||
          (a.serial_number || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [assets, filters, statusNow]);

  const stats = useMemo(() => ({
    total: assets.length,
    online: assets.filter(a => getEffectiveAssetStatus(a, statusNow) === "online").length,
    agentRegistered: assets.filter(a => a.registered_by_agent).length,
    warrantyAlerts: assets.filter(a => isWarrantyAlert(a.warranty_expiration)).length,
    vmCount: assets.filter(a => a.is_virtual_machine || (Array.isArray(a.virtualization_software) && a.virtualization_software.length > 0)).length,
  }), [assets, statusNow]);

  const sorted = useMemo(() => {
    if (!sortBy) return filtered;
    return [...filtered].sort((a, b) => {
      let valA, valB;
      if (sortBy === "client_name") {
        valA = (clientMap[a.client_id]?.name || "").toLowerCase();
        valB = (clientMap[b.client_id]?.name || "").toLowerCase();
      } else {
        valA = (a[sortBy] || "").toString().toLowerCase();
        valB = (b[sortBy] || "").toString().toLowerCase();
      }
      if (valA < valB) return sortDir === "asc" ? -1 : 1;
      if (valA > valB) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }, [filtered, sortBy, sortDir, clientMap]);

  const totalPages = Math.ceil(sorted.length / pageSize);
  const clampedPage = Math.min(currentPage, Math.max(0, totalPages - 1));
  const pagedAssets = sorted.slice(clampedPage * pageSize, clampedPage * pageSize + pageSize);

  const handleGenerateAgent = async (clientId, clientName) => {
    if (!clientId) {
      toast({ title: "Selecione uma empresa", description: "Selecione uma empresa no filtro para gerar o agente.", variant: "destructive" });
      return;
    }
    setGeneratingAgent(true);
    try {
      const res = await base44.functions.invoke("generateAgentScript", { client_id: clientId });
      if (res.data?.error) throw new Error(res.data.error);
      const installerBase64 = res.data?.installer_zip_base64;
      if (!installerBase64) throw new Error("Pacote seguro do agente não foi recebido.");
      const binary = atob(installerBase64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      const blob = new Blob([bytes], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `agente-tecin-v${LATEST_AGENT_VERSION}-${(clientName || "cliente").replace(/\s+/g, "-").toLowerCase()}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: "Pacote do agente gerado!", description: "Extraia o ZIP e execute instalar-agente.cmd como administrador." });
    } catch (err) {
      toast({ title: "Erro ao gerar agente", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setGeneratingAgent(false);
    }
  };

  const handleGenerateKasperskyScript = async (clientId, clientName) => {
    if (!clientId) {
      toast({ title: "Selecione uma empresa", description: "Selecione uma empresa no filtro para gerar o script.", variant: "destructive" });
      return;
    }
    setGeneratingKaspersky(true);
    try {
      const res = await base44.functions.invoke("generateKasperskySetupScript", { client_id: clientId });
      if (res.data?.error) throw new Error(res.data.error);
      const script = res.data?.script;
      if (!script) throw new Error("Script vazio recebido do endpoint.");

      const blob = new Blob([script], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `setup-kaspersky-${(clientName || "cliente").replace(/\s+/g, "-").toLowerCase()}.bat`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: "Script Antivírus gerado!", description: "Baixe o .bat e execute na máquina com antivírus. Ele abrirá o antivírus e mostrará as instruções de exclusão." });
    } catch (err) {
      toast({ title: "Erro ao gerar script Antivírus", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setGeneratingKaspersky(false);
    }
  };

  if (!canAccess) {
    return (
      <UnderConstruction
        title="Acesso Negado"
        message="Você não tem permissão para acessar a gestão de ativos. Esta área é restrita a administradores e gestores."
      />
    );
  }

  if (isGestor) {
    return (
      <UnderConstruction
        title="Em Construção"
        message="A gestão de ativos está em desenvolvimento e em breve estará disponível para gestores."
      />
    );
  }

  const selectedClient = filters.client_id ? clientMap[filters.client_id] : null;

  const StatCard = ({ icon: Icon, label, value, color }) => (
    <div className="bg-card rounded-xl border border-border p-4 flex items-center gap-3">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-foreground/50 truncate">{label}</p>
        <p className="text-xl font-heading font-bold text-foreground">{value}</p>
      </div>
    </div>
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-0.5">// ATIVOS</div>
          <h1 className="text-2xl font-heading font-bold text-foreground">Gestão de Ativos</h1>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              onClick={() => setShowAgentUpdates(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-border text-foreground/70 hover:border-primary hover:text-primary text-sm font-semibold transition-colors"
            >
              <RefreshCw className="w-4 h-4" /> Atualizações do agente
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => setShowPatchPolicies(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-border text-foreground/70 hover:border-primary hover:text-primary text-sm font-semibold transition-colors"
            >
              <CalendarClock className="w-4 h-4" /> Políticas de patches
            </button>
          )}
          {canAccess && (
            <button
              onClick={() => setShowReport(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-border text-foreground/70 hover:border-primary hover:text-primary text-sm font-semibold transition-colors"
            >
              <FileText className="w-4 h-4" /> Gerar Relatório
            </button>
          )}
          {canAccess && (
            <button
              onClick={() => {
                exportToCSV(
                  filtered.map(a => ({
                    Hostname: a.hostname,
                    Empresa: clientMap[a.client_id]?.name || "",
                    Tipo: a.asset_type,
                    Sistema_Operacional: a.operating_system,
                    IP_Local: a.ip_local,
                    IP_Publico: a.public_ip || "",
                    Cidade: a.geo_city || "",
                    Estado: a.geo_region || "",
                    Fabricante: a.manufacturer,
                    Modelo: a.model,
                    Numero_Serie: a.serial_number,
                    Processador: a.cpu,
                    RAM: a.ram,
                    Armazenamento: a.disk,
                    Usuario_Windows: a.logged_in_user,
                    Eh_VM: a.is_virtual_machine ? "Sim" : "Não",
                    Hipervisor: a.vm_hypervisor || "",
                    SW_Virtualizacao: Array.isArray(a.virtualization_software) ? a.virtualization_software.join("; ") : "",
                    Status: getEffectiveAssetStatus(a, statusNow),
                    RustDesk_ID: a.rustdesk_id || "",
                    Versao_Agente: a.agent_version,
                    Visto_Por_Ultimo: a.last_seen_at,
                  })),
                  `ativos_${new Date().toISOString().slice(0, 10)}`
                );
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-border text-foreground/70 hover:border-primary hover:text-primary text-sm font-semibold transition-colors"
            >
              <Download className="w-4 h-4" /> Exportar CSV
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => { setEditingAsset(null); setShowForm(true); }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-4 h-4" /> Novo Ativo
            </button>
          )}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <StatCard icon={Cpu} label="Total de Ativos" value={stats.total} color="bg-primary/10 text-primary" />
        <StatCard icon={CheckCircle2} label="Ativos Online" value={stats.online} color="bg-green-100 text-green-700" />
        <StatCard icon={Bot} label="Registrados pelo Agente" value={stats.agentRegistered} color="bg-blue-100 text-blue-700" />
        <StatCard icon={AlertTriangle} label="Alertas de Garantia" value={stats.warrantyAlerts} color="bg-amber-100 text-amber-700" />
        <StatCard icon={Layers} label="VMs / Virtualização" value={stats.vmCount} color="bg-purple-100 text-purple-700" />
      </div>

      {/* Filters */}
      <div className="bg-card rounded-xl border border-border p-4 mb-4">
        <div className="flex items-center gap-2 overflow-x-auto flex-nowrap pb-1">
          <Filter className="w-4 h-4 text-foreground/40 shrink-0" />
          <div className="relative w-[200px] shrink-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30" />
            <input
              value={filters.search}
              onChange={e => { setFilters(prev => ({ ...prev, search: e.target.value })); setCurrentPage(0); }}
              placeholder="Buscar por hostname, IP, SO..."
              className="w-full pl-8 pr-3 py-1.5 text-sm rounded-md border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
            />
          </div>
          <select
            value={filters.client_id}
            onChange={e => { setFilters(prev => ({ ...prev, client_id: e.target.value })); setCurrentPage(0); }}
            className="text-sm rounded-md border border-input bg-background px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors shrink-0"
          >
            <option value="">Todas as empresas</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select
            value={filters.asset_type}
            onChange={e => { setFilters(prev => ({ ...prev, asset_type: e.target.value })); setCurrentPage(0); }}
            className="text-sm rounded-md border border-input bg-background px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors shrink-0"
          >
            <option value="">Todos os tipos</option>
            {ASSET_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select
            value={filters.status}
            onChange={e => { setFilters(prev => ({ ...prev, status: e.target.value })); setCurrentPage(0); }}
            className="text-sm rounded-md border border-input bg-background px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors shrink-0"
          >
            <option value="">Todos os status</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="warning">Atenção</option>
          </select>
          <select
            value={filters.vm_filter}
            onChange={e => { setFilters(prev => ({ ...prev, vm_filter: e.target.value })); setCurrentPage(0); }}
            className="text-sm rounded-md border border-input bg-background px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors shrink-0"
          >
            <option value="">Físico e VM</option>
            <option value="is_vm">É VM</option>
            <option value="has_vm_sw">Tem SW Virtualização</option>
            <option value="physical">Apenas Físico</option>
          </select>
          {isAdmin && (
            <button
              onClick={() => handleGenerateAgent(filters.client_id, selectedClient?.name)}
              disabled={generatingAgent}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-foreground text-background text-sm font-semibold hover:bg-foreground/90 transition-colors disabled:opacity-50 shrink-0"
              title={selectedClient ? `Gerar agente legado para migração de ${selectedClient.name}` : "Selecione uma empresa primeiro"}
            >
              {generatingAgent ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Agente legado
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => handleGenerateKasperskyScript(filters.client_id, selectedClient?.name)}
              disabled={generatingKaspersky}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-green-600 text-white text-sm font-semibold hover:bg-green-700 transition-colors disabled:opacity-50 shrink-0"
              title="Gera um script que abre o antivírus e mostra como adicionar exclusões do agente"
            >
              {generatingKaspersky ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
              Script Antivírus
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        {loading ? (
          <div className="text-center py-12 text-sm text-foreground/50">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-foreground/30" />
            Carregando ativos...
          </div>
        ) : pagedAssets.length === 0 ? (
          <div className="text-center py-12">
            <Cpu className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
            <p className="text-sm text-foreground/50">Nenhum ativo encontrado.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-secondary/30">
                  <th className="text-left text-xs font-semibold text-foreground/60 uppercase tracking-wider px-4 py-2.5 cursor-pointer hover:text-foreground select-none" onClick={() => handleSort("asset_type")}>
                    <span className="inline-flex items-center">Tipo {sortBy === "asset_type" ? (sortDir === "asc" ? <ArrowUp className="w-3 h-3 ml-0.5 text-primary" /> : <ArrowDown className="w-3 h-3 ml-0.5 text-primary" />) : <ArrowUpDown className="w-3 h-3 ml-0.5 opacity-40" />}</span>
                  </th>
                  <th className="text-left text-xs font-semibold text-foreground/60 uppercase tracking-wider px-4 py-2.5 cursor-pointer hover:text-foreground select-none" onClick={() => handleSort("hostname")}>
                    <span className="inline-flex items-center">Hostname {sortBy === "hostname" ? (sortDir === "asc" ? <ArrowUp className="w-3 h-3 ml-0.5 text-primary" /> : <ArrowDown className="w-3 h-3 ml-0.5 text-primary" />) : <ArrowUpDown className="w-3 h-3 ml-0.5 opacity-40" />}</span>
                  </th>
                  <th className="text-left text-xs font-semibold text-foreground/60 uppercase tracking-wider px-4 py-2.5 hidden md:table-cell cursor-pointer hover:text-foreground select-none" onClick={() => handleSort("client_name")}>
                    <span className="inline-flex items-center">Empresa {sortBy === "client_name" ? (sortDir === "asc" ? <ArrowUp className="w-3 h-3 ml-0.5 text-primary" /> : <ArrowDown className="w-3 h-3 ml-0.5 text-primary" />) : <ArrowUpDown className="w-3 h-3 ml-0.5 opacity-40" />}</span>
                  </th>
                  <th className="text-left text-xs font-semibold text-foreground/60 uppercase tracking-wider px-4 py-2.5 hidden lg:table-cell">Sistema</th>
                  <th className="text-left text-xs font-semibold text-foreground/60 uppercase tracking-wider px-4 py-2.5 hidden lg:table-cell">IP Local</th>
                  <th className="text-left text-xs font-semibold text-foreground/60 uppercase tracking-wider px-4 py-2.5 hidden md:table-cell cursor-pointer hover:text-foreground select-none" onClick={() => handleSort("agent_version")}>
                    <span className="inline-flex items-center">Agente {sortBy === "agent_version" ? (sortDir === "asc" ? <ArrowUp className="w-3 h-3 ml-0.5 text-primary" /> : <ArrowDown className="w-3 h-3 ml-0.5 text-primary" />) : <ArrowUpDown className="w-3 h-3 ml-0.5 opacity-40" />}</span>
                  </th>
                  <th className="text-left text-xs font-semibold text-foreground/60 uppercase tracking-wider px-4 py-2.5">Status</th>
                  <th className="text-left text-xs font-semibold text-foreground/60 uppercase tracking-wider px-4 py-2.5 hidden md:table-cell">Atualizado</th>
                </tr>
              </thead>
              <tbody>
                {pagedAssets.map(asset => {
                  const TypeIcon = TYPE_ICONS[asset.asset_type] || Box;
                  const client = clientMap[asset.client_id];
                  const effStatus = getEffectiveAssetStatus(asset, statusNow);
                  const agentOutdated = isAgentOutdated(asset.agent_version);
                  return (
                    <tr
                      key={asset.id}
                      onClick={() => setSelectedAsset(asset)}
                      className="border-b border-border last:border-0 hover:bg-secondary/30 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="w-8 h-8 rounded-lg bg-secondary/50 flex items-center justify-center">
                          <TypeIcon className="w-4 h-4 text-foreground/60" />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-foreground">{asset.hostname}</span>
                          {asset.registered_by_agent && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium shrink-0">Agente</span>
                          )}
                          {asset.is_virtual_machine && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium shrink-0" title={`VM: ${asset.vm_hypervisor || "Hipervisor desconhecido"}`}>
                              <Layers className="w-2.5 h-2.5" /> VM {asset.vm_hypervisor ? `· ${asset.vm_hypervisor}` : ""}
                            </span>
                          )}
                          {!asset.is_virtual_machine && Array.isArray(asset.virtualization_software) && asset.virtualization_software.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-medium shrink-0" title={asset.virtualization_software.join(", ")}>
                              <Layers className="w-2.5 h-2.5" /> Virtualização
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-foreground/40 md:hidden">{client?.name || "—"}</span>
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell text-foreground/70">{client?.name || "—"}</td>
                      <td className="px-4 py-3 hidden lg:table-cell text-foreground/70">{asset.operating_system || "—"}</td>
                      <td className="px-4 py-3 hidden lg:table-cell font-mono-tech text-xs text-foreground/70">{asset.ip_local || "—"}</td>
                      <td className="px-4 py-3 hidden md:table-cell">
                        {asset.agent_version ? (
                          <span className={`inline-flex items-center gap-1 text-xs font-mono-tech px-1.5 py-0.5 rounded ${agentOutdated ? "bg-red-100 text-red-700" : "bg-secondary/60 text-foreground/70"}`} title={agentOutdated ? `Desatualizado (atual: v${LATEST_AGENT_VERSION})` : "Atualizado"}>
                            <Tag className="w-3 h-3" />v{asset.agent_version}
                            {agentOutdated && <AlertTriangle className="w-3 h-3" />}
                          </span>
                        ) : (
                          <span className="text-xs text-foreground/30">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_CONFIG[effStatus]?.className}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${STATUS_CONFIG[effStatus]?.dot}`} />
                          {STATUS_CONFIG[effStatus]?.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell text-xs text-foreground/50">{formatDateTime(asset.updated_date)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 p-3 border-t border-border">
            <button
              onClick={() => setCurrentPage(Math.max(0, clampedPage - 1))}
              disabled={clampedPage === 0}
              className="p-1.5 rounded-md border border-border hover:border-primary hover:text-primary transition-colors disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm text-foreground/60 px-2">{clampedPage + 1} / {totalPages}</span>
            <button
              onClick={() => setCurrentPage(Math.min(totalPages - 1, clampedPage + 1))}
              disabled={clampedPage === totalPages - 1}
              className="p-1.5 rounded-md border border-border hover:border-primary hover:text-primary transition-colors disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Modals */}
      {showForm && (
        <AssetForm
          asset={editingAsset}
          clients={clients}
          onClose={() => { setShowForm(false); setEditingAsset(null); }}
          onSave={() => { setShowForm(false); setEditingAsset(null); loadAll(); }}
        />
      )}

      {showMaintenance && selectedAsset && (
        <AssetMaintenanceForm
          asset={selectedAsset}
          onClose={() => setShowMaintenance(false)}
          onSave={() => { setShowMaintenance(false); }}
        />
      )}

      {showReport && (
        <AssetReportModal
          assets={filtered}
          clients={clients}
          onClose={() => setShowReport(false)}
        />
      )}

      {showPatchPolicies && isAdmin && (
        <PatchPolicyManager
          assets={assets}
          clients={clients}
          onClose={() => setShowPatchPolicies(false)}
        />
      )}

      {showAgentUpdates && isAdmin && (
        <AgentUpdateManager
          clients={clients}
          onClose={() => setShowAgentUpdates(false)}
        />
      )}

      {selectedAsset && !showForm && !showMaintenance && (
        <AssetDetailPanel
          asset={selectedAsset}
          client={clientMap[selectedAsset.client_id]}
          isAdmin={isAdmin}
          generatingAgent={generatingAgent}
          onEdit={() => { setEditingAsset(selectedAsset); setSelectedAsset(null); setShowForm(true); }}
          onAddMaintenance={() => setShowMaintenance(true)}
          onGenerateAgent={() => handleGenerateAgent(selectedAsset.client_id, clientMap[selectedAsset.client_id]?.name)}
          onClose={() => setSelectedAsset(null)}
        />
      )}
    </div>
  );
}