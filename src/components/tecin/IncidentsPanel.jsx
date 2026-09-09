import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import {
  AlertOctagon, Loader2, ShieldAlert, Clock, Activity,
  ChevronDown, ChevronRight, Bug, Server, RefreshCw, Filter, ExternalLink,
  ChevronLeft, Eraser, CheckCircle2, Ban
} from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { useIsDemoMode } from "@/contexts/DemoModeContext";
import { usePermission } from "@/hooks/usePermission";

const SEVERITY_CONFIG = {
  critical: { label: "Crítico", className: "bg-red-100 text-red-700 border-red-200", icon: AlertOctagon },
  high: { label: "Alto", className: "bg-orange-100 text-orange-700 border-orange-200", icon: ShieldAlert },
  medium: { label: "Médio", className: "bg-amber-100 text-amber-700 border-amber-200", icon: AlertOctagon },
  low: { label: "Baixo", className: "bg-blue-100 text-blue-700 border-blue-200", icon: Bug },
};

const STATUS_CONFIG = {
  open: { label: "Novo", className: "bg-red-100 text-red-700", filterKey: "new" },
  in_progress: { label: "Em Análise", className: "bg-amber-100 text-amber-700", filterKey: "in_progress" },
  resolved: { label: "Resolvido", className: "bg-green-100 text-green-700", filterKey: "resolved" },
  closed: { label: "Fechado", className: "bg-slate-100 text-slate-500", filterKey: "resolved" },
  dismissed: { label: "Ignorado", className: "bg-slate-100 text-slate-500", filterKey: "resolved" },
};

function getSeverity(score) {
  if (score >= 75) return "critical";
  if (score >= 50) return "high";
  if (score >= 25) return "medium";
  return "low";
}

export default function IncidentsPanel() {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedIncident, setExpandedIncident] = useState(null);
  const [statusFilter, setStatusFilter] = useState("new,in_progress");
  const [severityFilter, setSeverityFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 10;

  useEffect(() => { setPage(0); }, [statusFilter, severityFilter, searchTerm]);
  const isDemoMode = useIsDemoMode();

  const loadIncidents = useCallback(async () => {
    if (isDemoMode) { setIncidents([]); setLoading(false); return; }
    setLoading(true);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "listIncidents",
        params: { perPage: 50 }
      });
      if (res.data?.success) {
        setIncidents(res.data.data?.items || []);
      } else {
        toast({ title: "Erro ao buscar incidentes", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => { loadIncidents(); }, [loadIncidents]);

  const { can } = usePermission();
  const canWrite = can("security.write");
  const [clearing, setClearing] = useState(false);
  const [updatingIncident, setUpdatingIncident] = useState(null);

  const handleIncidentStatus = async (inc, newStatus) => {
    if (!inc.incidentId) return;
    setUpdatingIncident(inc.incidentId);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "changeIncidentStatus",
        params: { incidentId: inc.incidentId, status: newStatus }
      });
      if (res.data?.success) {
        toast({ title: "Incidente atualizado", description: newStatus === 4 ? "Marcado como falso positivo." : "Marcado como fechado." });
        loadIncidents();
      } else {
        toast({ title: "Erro ao atualizar incidente", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setUpdatingIncident(null);
    }
  };

  const handleClearIncidents = async () => {
    const targets = filtered.filter(inc => inc.incidentId);
    const confirmed = window.confirm(
      `Limpar ${targets.length} incidente(s) filtrado(s)?\n\n` +
      `Todos serão marcados como fechados (incidente confirmado) no Bitdefender e sairão da lista de incidentes ativos.`
    );
    if (!confirmed) return;
    setClearing(true);
    let closed = 0;
    try {
      for (const inc of targets) {
        const res = await base44.functions.invoke("bitdefenderApi", {
          action: "changeIncidentStatus",
          params: { incidentId: inc.incidentId, status: 3 }
        });
        if (res.data?.success) closed++;
        // Intervalo entre chamadas para respeitar o rate limit do Bitdefender
        await new Promise(r => setTimeout(r, 500));
      }
      toast({ title: "Incidentes limpos", description: `${closed} de ${targets.length} incidentes marcados como fechados.` });
      loadIncidents();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setClearing(false);
    }
  };

  const filtered = incidents.filter(inc => {
    // Status filter
    if (statusFilter) {
      const statusCfg = STATUS_CONFIG[inc.status] || STATUS_CONFIG.open;
      if (!statusFilter.split(",").includes(statusCfg.filterKey)) return false;
    }
    // Severity filter
    if (severityFilter) {
      const sevKey = getSeverity(inc.severityScore || 0);
      if (sevKey !== severityFilter) return false;
    }
    // Search filter
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const det = inc.details || {};
      const haystack = [
        det.detectionName, det.computerName, det.computerFqdn, det.computerIp,
        ...(inc.attackTypes || []),
        inc.mainAction,
        `incidente #${inc.incidentNumber}`
      ].filter(Boolean).join(" ").toLowerCase();
      if (!haystack.includes(term)) return false;
    }
    return true;
  });

  const counts = {
    new: incidents.filter(i => i.status === "open").length,
    in_progress: incidents.filter(i => i.status === "in_progress").length,
    resolved: incidents.filter(i => i.status === "resolved" || i.status === "closed").length,
    total: incidents.length,
  };

  const toggleIncident = (id) => {
    setExpandedIncident(expandedIncident === id ? null : id);
  };

  return (
    <div className="bg-card rounded-xl border border-border p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// INCIDENTES EDR</div>
          <h2 className="text-xl font-heading font-bold text-foreground">Centro de Resposta a Incidentes</h2>
        </div>
        <div className="flex items-center gap-2">
          {canWrite && filtered.length > 0 && (
            <button
              onClick={handleClearIncidents}
              disabled={clearing}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-border text-sm font-semibold text-foreground/70 hover:border-destructive hover:text-destructive transition-colors disabled:opacity-50"
              title="Marcar todos os incidentes filtrados como fechados"
            >
              {clearing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eraser className="w-4 h-4" />}
              {clearing ? "Limpando..." : "Limpar Incidentes"}
            </button>
          )}
          <button
            onClick={loadIncidents}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Atualizar
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="rounded-lg border p-4 bg-red-50 text-red-700 border-red-200">
          <div className="flex items-center justify-between mb-1">
            <AlertOctagon className="w-5 h-5" />
            <span className="text-2xl font-heading font-bold">{counts.new}</span>
          </div>
          <p className="text-xs font-medium opacity-80">Novos</p>
        </div>
        <div className="rounded-lg border p-4 bg-amber-50 text-amber-700 border-amber-200">
          <div className="flex items-center justify-between mb-1">
            <Activity className="w-5 h-5" />
            <span className="text-2xl font-heading font-bold">{counts.in_progress}</span>
          </div>
          <p className="text-xs font-medium opacity-80">Em Análise</p>
        </div>
        <div className="rounded-lg border p-4 bg-green-50 text-green-700 border-green-200">
          <div className="flex items-center justify-between mb-1">
            <ShieldAlert className="w-5 h-5" />
            <span className="text-2xl font-heading font-bold">{counts.resolved}</span>
          </div>
          <p className="text-xs font-medium opacity-80">Resolvidos</p>
        </div>
        <div className="rounded-lg border p-4 bg-slate-50 text-slate-700 border-slate-200">
          <div className="flex items-center justify-between mb-1">
            <Bug className="w-5 h-5" />
            <span className="text-2xl font-heading font-bold">{counts.total}</span>
          </div>
          <p className="text-xs font-medium opacity-80">Total</p>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Filter className="w-3.5 h-3.5 text-foreground/40 shrink-0" />
        {/* Status filters */}
        {[
          { key: "new,in_progress", label: "Ativos" },
          { key: "new", label: "Novos" },
          { key: "in_progress", label: "Em Análise" },
          { key: "resolved", label: "Resolvidos" },
          { key: "", label: "Todos" },
        ].map(btn => (
          <button
            key={btn.key}
            onClick={() => setStatusFilter(btn.key)}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors shrink-0 ${
              statusFilter === btn.key
                ? "bg-primary text-white"
                : "bg-secondary/50 text-foreground/60 hover:bg-secondary"
            }`}
          >
            {btn.label}
          </button>
        ))}
        {/* Divider */}
        <div className="w-px h-5 bg-border mx-1 shrink-0" />
        {/* Severity filters */}
        {[
          { key: "critical", label: "Crítico" },
          { key: "high", label: "Alto" },
          { key: "medium", label: "Médio" },
          { key: "", label: "Severidade" },
        ].map(btn => (
          <button
            key={btn.key || "all"}
            onClick={() => setSeverityFilter(btn.key)}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors shrink-0 ${
              severityFilter === btn.key
                ? "bg-foreground text-white"
                : "bg-secondary/50 text-foreground/60 hover:bg-secondary"
            }`}
          >
            {btn.label}
          </button>
        ))}
        {/* Search */}
        <div className="relative ml-auto shrink-0 min-w-[200px]">
          <input
            type="text"
            placeholder="Buscar endpoint, ataque..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-3 pr-8 py-1.5 text-xs rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-foreground/40 hover:text-foreground"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Result count */}
      {!loading && filtered.length > 0 && (
        <div className="text-xs text-foreground/40 mb-2">
          {filtered.length} de {incidents.length} incidentes
        </div>
      )}

      {/* Incidents list */}
      {loading ? (
        <div className="text-center py-8 text-sm text-foreground/50">Carregando incidentes...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-8">
          <ShieldAlert className="w-10 h-10 text-green-500 mx-auto mb-2" />
          <p className="text-sm text-foreground/50">Nenhum incidente encontrado com os filtros selecionados.</p>
          {(statusFilter || severityFilter || searchTerm) && (
            <button
              onClick={() => { setStatusFilter(""); setSeverityFilter(""); setSearchTerm(""); }}
              className="text-xs text-primary hover:underline mt-2"
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <div>
        <div className="space-y-2">
          {filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE).map((inc, idx) => {
            const sevKey = getSeverity(inc.severityScore || 0);
            const sev = SEVERITY_CONFIG[sevKey];
            const SevIcon = sev.icon;
            const status = STATUS_CONFIG[inc.status] || STATUS_CONFIG.open;
            const incKey = inc.incidentId || idx;
            const isExpanded = expandedIncident === incKey;
            const det = inc.details || {};
            return (
              <div key={incKey} className={`rounded-lg border ${sev.className}`}>
                <button
                  onClick={() => toggleIncident(incKey)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-black/5 transition-colors text-left"
                >
                  {isExpanded
                    ? <ChevronDown className="w-4 h-4 shrink-0" />
                    : <ChevronRight className="w-4 h-4 shrink-0" />
                  }
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-card/50">
                    <SevIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold truncate">
                      {det.detectionName || inc.attackTypes?.join(", ") || `Incidente #${inc.incidentNumber}`}
                    </div>
                    <div className="flex items-center gap-2 text-xs mt-0.5 flex-wrap">
                      <span className="font-medium">{sev.label} ({inc.severityScore})</span>
                      {det.computerName && (
                        <span className="flex items-center gap-0.5">
                          <Server className="w-3 h-3" /> {det.computerName}
                        </span>
                      )}
                      {inc.created && (
                        <span className="flex items-center gap-0.5">
                          <Clock className="w-3 h-3" /> {new Date(inc.created).toLocaleString("pt-BR")}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${status.className} shrink-0`}>
                    {status.label}
                  </span>
                </button>

                {isExpanded && (
                  <div className="px-4 pb-3 pt-1 border-t border-black/10 bg-card/30">
                    {/* Attack info */}
                    {inc.attackTypes && inc.attackTypes.length > 0 && (
                      <div className="text-xs text-foreground/60 mb-1 mt-2">
                        <span className="font-semibold">Tipo de Ataque:</span> {inc.attackTypes.join(", ")}
                      </div>
                    )}
                    {inc.mainAction && (
                      <div className="text-xs text-foreground/60 mb-1">
                        <span className="font-semibold">Ação:</span> {inc.mainAction}
                      </div>
                    )}
                    {det.computerIp && (
                      <div className="text-xs text-foreground/60 mb-1">
                        <span className="font-semibold">IP:</span> {det.computerIp}
                      </div>
                    )}
                    {det.computerFqdn && (
                      <div className="text-xs text-foreground/60 mb-1">
                        <span className="font-semibold">FQDN:</span> {det.computerFqdn}
                      </div>
                    )}
                    {det.userName && (
                      <div className="text-xs text-foreground/60 mb-1">
                        <span className="font-semibold">Usuário:</span> {det.userName}
                      </div>
                    )}
                    {det.processName && (
                      <div className="text-xs text-foreground/60 mb-1">
                        <span className="font-semibold">Processo:</span> {det.processName}
                      </div>
                    )}
                    {det.processHash && (
                      <div className="text-xs text-foreground/60 mb-1 break-all">
                        <span className="font-semibold">Hash:</span> {det.processHash}
                      </div>
                    )}
                    {det.commandLine && (
                      <div className="text-xs text-foreground/60 mb-1 break-all">
                        <span className="font-semibold">Linha de comando:</span> {det.commandLine}
                      </div>
                    )}
                    {det.filePath && (
                      <div className="text-xs text-foreground/60 mb-1 break-all">
                        <span className="font-semibold">Arquivo:</span> {det.filePath}
                      </div>
                    )}
                    {/* Counters */}
                    {det.counters && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {det.counters.endpoints > 0 && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Endpoints: {det.counters.endpoints}</span>
                        )}
                        {det.counters.files > 0 && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Arquivos: {det.counters.files}</span>
                        )}
                        {det.counters.processes > 0 && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Processos: {det.counters.processes}</span>
                        )}
                        {det.counters.events > 0 && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Eventos: {det.counters.events}</span>
                        )}
                        {det.counters.registries > 0 && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Registros: {det.counters.registries}</span>
                        )}
                      </div>
                    )}
                    {/* Incident actions */}
                    {canWrite && status.filterKey !== "resolved" && (
                      <div className="flex items-center gap-2 mt-3">
                        <button
                          onClick={() => handleIncidentStatus(inc, 3)}
                          disabled={updatingIncident === inc.incidentId}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                        >
                          {updatingIncident === inc.incidentId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                          Fechar incidente
                        </button>
                        <button
                          onClick={() => handleIncidentStatus(inc, 4)}
                          disabled={updatingIncident === inc.incidentId}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Falso positivo
                        </button>
                      </div>
                    )}
                    {/* Link to GravityZone */}
                    {inc.incidentLink && (
                      <a
                        href={inc.incidentLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 mt-3 text-xs text-primary hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Ver no GravityZone
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-2 mt-4">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-border text-xs font-semibold text-foreground/70 hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
            </button>
            <span className="text-xs text-foreground/50">
              Página {page + 1} de {Math.ceil(filtered.length / PAGE_SIZE)}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(Math.ceil(filtered.length / PAGE_SIZE) - 1, p + 1))}
              disabled={page >= Math.ceil(filtered.length / PAGE_SIZE) - 1}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-border text-xs font-semibold text-foreground/70 hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Próxima <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        </div>
      )}
    </div>
  );
}