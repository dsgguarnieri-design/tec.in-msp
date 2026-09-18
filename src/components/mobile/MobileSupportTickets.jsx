import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { LifeBuoy, Clock, Plus, Filter, X, Download, Loader2, FileText, ChevronDown, CheckSquare, Square, MessageCircle as WhatsAppIcon, Search, MapPin, Monitor, CalendarClock } from "lucide-react";
import TicketConversation from "@/components/tecin/TicketConversation";
import { exportTicketsPDF } from "@/utils/exportTicketPDF";
import { formatDate, formatDateTime, toUTCTime } from "@/utils/formatDate";
import { filterVisibleTickets } from "@/utils/ticketAccess";
import { isTicketScheduled } from "@/utils/ticketSla";

const STATUS_CONFIG = {
  open: { label: "Aberto", className: "bg-primary/10 text-primary" },
  in_progress: { label: "Em Andamento", className: "bg-blue-100 text-blue-700" },
  service_completed: { label: "Concluído", className: "bg-teal-100 text-teal-700" },
  reopened: { label: "Reaberto", className: "bg-amber-100 text-amber-700" },
  resolved: { label: "Resolvido", className: "bg-green-100 text-green-700" },
  closed: { label: "Fechado", className: "bg-slate-100 text-slate-500" },
};

const PRIORITY_CONFIG = {
  "Baixa": "bg-slate-100 text-slate-600",
  "Média": "bg-blue-100 text-blue-700",
  "Alta": "bg-orange-100 text-orange-700",
  "Crítica": "bg-red-100 text-red-700",
};

const SERVICE_TYPE_CONFIG = {
  local: { label: "Local", className: "bg-orange-100 text-orange-700", icon: MapPin },
  remoto: { label: "Remoto", className: "bg-purple-100 text-purple-700", icon: Monitor },
};

export default function MobileSupportTickets({ client, refreshTrigger, onOpenNewTicket }) {
  const { user } = useAuth();
  const isStaff = user?.role === "admin" || user?.role === "gestor" || user?.role === "tecnico";
  const unreadField = user?.role === "admin" ? "unread_count_admin" : (user?.role === "gestor" || user?.role === "tecnico") ? "unread_count_gestor" : "unread_count_client";
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("open");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterUser, setFilterUser] = useState("all");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [exportingCSV, setExportingCSV] = useState(false);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [selectedTicketIds, setSelectedTicketIds] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");

  const loadTickets = async () => {
    try {
      const tix = await base44.entities.SupportTicket.filter({ client_id: client.id }, "-created_date", 100);
      setTickets(filterVisibleTickets(tix, user, new Set([client.id])));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadTickets(); }, [client.id, refreshTrigger]);

  useEffect(() => {
    const unsubscribe = base44.entities.SupportTicket.subscribe(() => { loadTickets(); });
    return unsubscribe;
  }, [client.id]);

  // Polling fallback — refresh every 15s to catch counter updates
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.hidden || !navigator.onLine) return;
      loadTickets();
    }, 60000);
    return () => clearInterval(interval);
  }, [client.id]);

  const openTickets = tickets.filter(t => t.status === "open" || t.status === "in_progress" || t.status === "service_completed" || t.status === "reopened");
  const resolvedTickets = tickets.filter(t => t.status === "resolved" || t.status === "closed");

  const uniqueUsers = useMemo(() => {
    const map = new Map();
    tickets.forEach(t => {
      const email = t.opened_by_email || t.created_by_id;
      if (email && !map.has(email)) map.set(email, t.opened_by_name || email);
    });
    return Array.from(map.entries()).map(([email, name]) => ({ email, name }));
  }, [tickets]);

  const hasActiveFilters = filterStatus !== "all" || filterUser !== "all" || filterStartDate || filterEndDate || searchQuery.trim();

  const clearFilters = () => {
    setFilterStatus("all"); setFilterUser("all"); setFilterStartDate(""); setFilterEndDate(""); setSearchQuery("");
  };

  const applyFilters = (list) => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter(t => {
      if (filterStatus !== "all" && t.status !== filterStatus) return false;
      if (filterUser !== "all" && (t.opened_by_email || t.created_by_id) !== filterUser) return false;
      const ticketDate = new Date(toUTCTime(t.created_date));
      if (filterStartDate && ticketDate < new Date(filterStartDate + "T00:00:00-03:00")) return false;
      if (filterEndDate && ticketDate > new Date(filterEndDate + "T23:59:59-03:00")) return false;
      if (q) {
        const haystack = [t.ticket_number, t.subject, t.description, t.category, t.opened_by_name, t.opened_by_email, t.assigned_technician].filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  };

  const filteredOpen = applyFilters(openTickets);
  const filteredResolved = applyFilters(resolvedTickets);
  const displayed = activeTab === "open" ? filteredOpen : filteredResolved;
  const filteredTickets = applyFilters(tickets);

  const handleExportCSV = async (ticketsToExport) => {
    setExportingCSV(true);
    try {
      const allTickets = ticketsToExport || filterVisibleTickets(
        await base44.entities.SupportTicket.filter({ client_id: client.id }, "-created_date", 10000),
        user,
        new Set([client.id])
      );
      const headers = ["Número", "Assunto", "Categoria", "Prioridade", "Status", "Tipo de Atendimento", "Técnico", "Avaliação", "Data de Abertura", "Última Atualização"];
      const escapeCSV = (val) => { const s = String(val ?? ""); return (s.includes(",") || s.includes('"') || s.includes("\n")) ? `"${s.replace(/"/g, '""')}"` : s; };
      const statusLabels = { open: "Aberto", in_progress: "Em Andamento", service_completed: "Serviço Concluído", reopened: "Reaberto", resolved: "Resolvido", closed: "Fechado" };
      const serviceTypeLabels = { local: "Local", remoto: "Remoto" };
      const rows = allTickets.map(t => [
        t.ticket_number || "", t.subject || "", t.category || "", t.priority || "",
        statusLabels[t.status] || t.status || "", serviceTypeLabels[t.service_type] || "Não definido",
        t.assigned_technician || "", t.satisfaction_rating ? `${t.satisfaction_rating} estrela(s)` : "Não avaliado",
        t.created_date ? formatDateTime(t.created_date) : "",
        t.updated_date ? formatDateTime(t.updated_date) : "",
      ].map(escapeCSV));
      const csv = [headers.map(escapeCSV).join(","), ...rows.map(r => r.join(","))].join("\n");
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = `relatorio-chamados-${client.name || client.id}.csv`;
      document.body.appendChild(link); link.click(); document.body.removeChild(link); URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      toast({ title: "Erro ao exportar CSV", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setExportingCSV(false);
    }
  };

  const handleExportPDF = async (ticketsToExport) => {
    setExportingPDF(true);
    try {
      const allTickets = ticketsToExport || filterVisibleTickets(
        await base44.entities.SupportTicket.filter({ client_id: client.id }, "-created_date", 10000),
        user,
        new Set([client.id])
      );
      await exportTicketsPDF(client, allTickets);
    } catch (err) {
      console.error(err);
      toast({ title: "Erro ao exportar PDF", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setExportingPDF(false);
    }
  };

  const exporting = exportingCSV || exportingPDF;

  const handleExport = async (format) => {
    setShowExportMenu(false);
    const selected = selectedTicketIds.length > 0 ? tickets.filter(t => selectedTicketIds.includes(t.id)) : filteredTickets;
    if (format === "pdf") await handleExportPDF(selected);
    else await handleExportCSV(selected);
  };

  const toggleTicketSelection = (id) => {
    setSelectedTicketIds(prev => prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    setSelectedTicketIds(prev => prev.length === filteredTickets.length && filteredTickets.length > 0 ? [] : filteredTickets.map(t => t.id));
  };

  return (
    <div className="bg-card rounded-xl border border-border p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-heading font-bold text-foreground">Chamados</h2>
        <div className="flex items-center gap-2">
          <a
            href={base44.agents.getWhatsAppConnectURL("support_agent")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-green-500 text-green-700 active:bg-green-50"
            title="Assistente WhatsApp"
          >
            <WhatsAppIcon className="w-4 h-4" />
          </a>
          <button
            onClick={onOpenNewTicket}
            className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-primary text-white active:bg-primary/90"
            title="Novo Chamado"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-3 bg-secondary/30 rounded-lg p-1">
        <button
          onClick={() => setActiveTab("open")}
          className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors ${activeTab === "open" ? "bg-primary text-white" : "text-foreground/60"}`}
        >
          Abertos ({filteredOpen.length})
        </button>
        <button
          onClick={() => setActiveTab("resolved")}
          className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors ${activeTab === "resolved" ? "bg-primary text-white" : "text-foreground/60"}`}
        >
          Resolvidos ({filteredResolved.length})
        </button>
      </div>

      {/* Search */}
      <div className="relative mb-3">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground/40" />
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Buscar chamados..."
          className="w-full h-9 pl-8 pr-8 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-foreground/40">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Filter + Export row */}
      <div className="flex gap-2 mb-3">
        <button
          onClick={() => setShowFilters(v => !v)}
          className={`flex-1 py-2 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
            showFilters || hasActiveFilters ? "bg-primary/10 text-primary border border-primary/20" : "bg-secondary text-foreground/60"
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          Filtros
          {(hasActiveFilters || selectedTicketIds.length > 0) && (
            <span className="px-1.5 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold">
              {[filterStatus !== "all", filterUser !== "all", filterStartDate, filterEndDate, searchQuery.trim(), selectedTicketIds.length > 0].filter(Boolean).length}
            </span>
          )}
        </button>
        <div className="relative">
          <button
            onClick={() => setShowExportMenu(v => !v)}
            disabled={exporting || tickets.length === 0}
            className="px-4 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 bg-secondary text-foreground/60 disabled:opacity-50"
          >
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <ChevronDown className="w-3 h-3" />
          </button>
          {showExportMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)} />
              <div className="absolute right-0 mt-1 z-50 w-52 bg-popover rounded-lg border border-border shadow-lg overflow-hidden">
                <div className="px-3 py-2 bg-secondary/50 border-b border-border">
                  <p className="text-xs font-semibold text-foreground/70">
                    {selectedTicketIds.length > 0 ? `${selectedTicketIds.length} selecionado(s)` : "Todos os chamados"}
                  </p>
                </div>
                <button onClick={() => handleExport("pdf")} className="w-full flex items-center gap-2 px-3 py-3 text-sm text-foreground active:bg-secondary/50 text-left">
                  <FileText className="w-4 h-4 text-primary" /> Relatório PDF
                </button>
                <button onClick={() => handleExport("csv")} className="w-full flex items-center gap-2 px-3 py-3 text-sm text-foreground active:bg-secondary/50 text-left">
                  <Download className="w-4 h-4 text-primary" /> Exportar CSV
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Filters panel */}
      {showFilters && (
        <div className="mb-3 p-3 rounded-lg border border-border bg-secondary/30 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground/70 uppercase">Filtrar</span>
            {hasActiveFilters && (
              <button onClick={clearFilters} className="inline-flex items-center gap-1 text-xs text-foreground/50">
                <X className="w-3 h-3" /> Limpar
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-foreground/60 mb-1">Status</label>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="all">Todos</option>
                <option value="open">Aberto</option>
                <option value="in_progress">Em Andamento</option>
                <option value="reopened">Reaberto</option>
                <option value="resolved">Resolvido</option>
                <option value="closed">Fechado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-foreground/60 mb-1">Usuário</label>
              <select value={filterUser} onChange={e => setFilterUser(e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="all">Todos</option>
                {uniqueUsers.map(u => <option key={u.email} value={u.email}>{u.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-foreground/60 mb-1">Data inicial</label>
              <input type="date" value={filterStartDate} onChange={e => setFilterStartDate(e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-foreground/60 mb-1">Data final</label>
              <input type="date" value={filterEndDate} onChange={e => setFilterEndDate(e.target.value)} className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm" />
            </div>
          </div>

          <div className="pt-2 border-t border-border">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-foreground/70 uppercase">Selecionar para relatório</span>
              <div className="flex items-center gap-2">
                {selectedTicketIds.length > 0 && (
                  <button onClick={() => setSelectedTicketIds([])} className="text-xs text-foreground/50">
                    <X className="w-3 h-3" /> Limpar
                  </button>
                )}
                <button onClick={toggleSelectAll} className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                  {selectedTicketIds.length === filteredTickets.length && filteredTickets.length > 0 ? (
                    <><CheckSquare className="w-3.5 h-3.5" /> Desmarcar</>
                  ) : (
                    <><Square className="w-3.5 h-3.5" /> Todos</>
                  )}
                </button>
              </div>
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1">
              {filteredTickets.length === 0 ? (
                <p className="text-xs text-foreground/40 text-center py-3">Nenhum chamado.</p>
              ) : filteredTickets.map(t => {
                const isSelected = selectedTicketIds.includes(t.id);
                return (
                  <label key={t.id} className={`flex items-center gap-2 px-2 py-2 rounded-md border ${isSelected ? "border-primary bg-primary/5" : "border-border"}`}>
                    <button type="button" onClick={() => toggleTicketSelection(t.id)} className="shrink-0">
                      {isSelected ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4 text-foreground/30" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {t.ticket_number && <span className="font-mono-tech text-[10px] text-primary font-semibold shrink-0">{t.ticket_number}</span>}
                        <span className="text-xs text-foreground truncate">{t.subject}</span>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Ticket list */}
      {loading ? (
        <div className="text-center py-8 text-sm text-foreground/50">Carregando...</div>
      ) : displayed.length === 0 ? (
        <div className="text-center py-8">
          <LifeBuoy className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
          <p className="text-sm text-foreground/50">Nenhum chamado {activeTab === "open" ? "aberto" : "resolvido"}.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {displayed.map(ticket => (
            <button
              key={ticket.id}
              onClick={() => setSelectedTicket(ticket)}
              className="w-full text-left rounded-lg border border-border p-3 active:border-primary/40 transition-colors"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                  <LifeBuoy className="w-4 h-4 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {ticket.ticket_number && (
                      <span className="font-mono-tech text-[10px] text-primary font-semibold">{ticket.ticket_number}</span>
                    )}
                    {(ticket[unreadField] || 0) > 0 && (
                      <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-blue-600 text-white text-[9px] font-bold shrink-0">
                        {ticket[unreadField]}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-foreground truncate">{ticket.subject}</div>
                  <div className="flex items-center gap-1.5 text-[10px] text-foreground/50 mt-0.5">
                    <span>{ticket.category}</span>
                    <span>·</span>
                    <span className="flex items-center gap-0.5">
                      <Clock className="w-2.5 h-2.5" />
                      {formatDate(ticket.created_date)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                    {isTicketScheduled(ticket) && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full font-medium bg-indigo-100 text-indigo-700">
                        <CalendarClock className="w-2.5 h-2.5" />
                        Agendado {formatDate(ticket.scheduled_date)}
                      </span>
                    )}
                    {ticket.service_type && SERVICE_TYPE_CONFIG[ticket.service_type] && (
                      <span className={`inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full font-medium ${SERVICE_TYPE_CONFIG[ticket.service_type].className}`}>
                        {(() => { const Icon = SERVICE_TYPE_CONFIG[ticket.service_type].icon; return <Icon className="w-2.5 h-2.5" />; })()}
                        {SERVICE_TYPE_CONFIG[ticket.service_type].label}
                      </span>
                    )}
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${PRIORITY_CONFIG[ticket.priority] || ""}`}>{ticket.priority}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${STATUS_CONFIG[ticket.status]?.className || ""}`}>{STATUS_CONFIG[ticket.status]?.label || ticket.status}</span>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedTicket && (
        <TicketConversation
          ticket={selectedTicket}
          client={client}
          onClose={() => { setSelectedTicket(null); loadTickets(); }}
        />
      )}
    </div>
  );
}