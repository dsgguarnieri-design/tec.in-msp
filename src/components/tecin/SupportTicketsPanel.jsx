import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { LifeBuoy, MessageCircle, Clock, ChevronRight, Plus, MessageCircle as WhatsAppIcon, Filter, X, MapPin, Monitor, Download, Loader2, FileText, ChevronDown, CheckSquare, Square, Search, CalendarClock } from "lucide-react";
import TicketConversation from "@/components/tecin/TicketConversation";
import { exportTicketsPDF } from "@/utils/exportTicketPDF";
import { formatDate, formatDateTime, toUTCTime } from "@/utils/formatDate";
import { filterVisibleTickets } from "@/utils/ticketAccess";
import { usePermission } from "@/hooks/usePermission";
import { isTicketScheduled } from "@/utils/ticketSla";

const STATUS_CONFIG = {
open: { label: "Aberto", className: "bg-primary/10 text-primary" },
in_progress: { label: "Em Andamento", className: "bg-blue-100 text-blue-700" },
service_completed: { label: "Serviço Concluído", className: "bg-teal-100 text-teal-700" },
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

export default function SupportTicketsPanel({ client, refreshTrigger, onOpenNewTicket }) {
  const { user } = useAuth();
  const { can } = usePermission();
  const canReadTickets = can("tickets.read");
  const canWriteTickets = can("tickets.write");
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
      const tix = await base44.entities.SupportTicket.filter(
        { client_id: client.id },
        "-created_date",
        100
      );
      setTickets(filterVisibleTickets(tix, user, new Set([client.id])));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, [client.id, refreshTrigger]);

  useEffect(() => {
    const urlTicketId = new URLSearchParams(window.location.search).get("ticket");
    const pendingTicketId = urlTicketId || window.localStorage.getItem("sentix-open-ticket");
    if (!pendingTicketId || !tickets.length) return;
    const pendingTicket = tickets.find((ticket) => ticket.id === pendingTicketId);
    if (!pendingTicket) return;
    setSelectedTicket(pendingTicket);
    setActiveTab(["resolved", "closed"].includes(pendingTicket.status) ? "resolved" : "open");
    window.localStorage.removeItem("sentix-open-ticket");
    if (urlTicketId) {
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, "", cleanUrl);
    }
  }, [tickets]);

  useEffect(() => {
    const unsubscribe = base44.entities.SupportTicket.subscribe(() => {
      loadTickets();
    });
    return unsubscribe;
  }, [client.id]);

  // Polling fallback — refresh every 15s to catch counter updates
  // that may not trigger realtime events (e.g. service-role updates)
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.hidden || !navigator.onLine) return;
      loadTickets();
    }, 60000);
    return () => clearInterval(interval);
  }, [client.id]);

  const openTickets = tickets.filter((t) => t.status === "open" || t.status === "in_progress" || t.status === "service_completed" || t.status === "reopened");
  const resolvedTickets = tickets.filter((t) => t.status === "resolved" || t.status === "closed");

  const uniqueUsers = useMemo(() => {
    const map = new Map();
    tickets.forEach((t) => {
      const email = t.opened_by_email || t.created_by_id;
      if (email && !map.has(email)) {
        map.set(email, t.opened_by_name || email);
      }
    });
    return Array.from(map.entries()).map(([email, name]) => ({ email, name }));
  }, [tickets]);

  if (!canReadTickets) return null;

  const hasActiveFilters = filterStatus !== "all" || filterUser !== "all" || filterStartDate || filterEndDate || searchQuery.trim();

  const clearFilters = () => {
    setFilterStatus("all");
    setFilterUser("all");
    setFilterStartDate("");
    setFilterEndDate("");
    setSearchQuery("");
  };

  const applyFilters = (list) => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((t) => {
      if (filterStatus !== "all" && t.status !== filterStatus) return false;
      if (filterUser !== "all" && (t.opened_by_email || t.created_by_id) !== filterUser) return false;
      const ticketDate = new Date(toUTCTime(t.created_date));
      if (filterStartDate) {
        const start = new Date(filterStartDate + "T00:00:00-03:00");
        if (ticketDate < start) return false;
      }
      if (filterEndDate) {
        const end = new Date(filterEndDate + "T23:59:59-03:00");
        if (ticketDate > end) return false;
      }
      if (q) {
        const haystack = [
          t.ticket_number, t.subject, t.description, t.category,
          t.opened_by_name, t.opened_by_email, t.assigned_technician,
        ].filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  };

  const filteredOpen = applyFilters(openTickets);
  const filteredResolved = applyFilters(resolvedTickets);
  const displayed = activeTab === "open" ? filteredOpen : filteredResolved;

  const handleExportCSV = async (ticketsToExport) => {
    setExportingCSV(true);
    try {
      const allTickets = ticketsToExport || filterVisibleTickets(
        await base44.entities.SupportTicket.filter(
          { client_id: client.id },
          "-created_date",
          10000
        ),
        user,
        new Set([client.id])
      );

      const headers = [
        "Número", "Assunto", "Categoria", "Prioridade", "Status",
        "Tipo de Atendimento", "Técnico", "Avaliação",
        "Data de Abertura", "Última Atualização"
      ];

      const escapeCSV = (val) => {
        const s = String(val ?? "");
        if (s.includes(",") || s.includes('"') || s.includes("\n")) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };

      const statusLabels = { open: "Aberto", in_progress: "Em Andamento", service_completed: "Serviço Concluído", reopened: "Reaberto", resolved: "Resolvido", closed: "Fechado" };
      const serviceTypeLabels = { local: "Local", remoto: "Remoto" };

      const rows = allTickets.map((t) => [
        t.ticket_number || "",
        t.subject || "",
        t.category || "",
        t.priority || "",
        statusLabels[t.status] || t.status || "",
        serviceTypeLabels[t.service_type] || "Não definido",
        t.assigned_technician || "",
        t.satisfaction_rating ? `${t.satisfaction_rating} estrela(s)` : "Não avaliado",
        t.created_date ? formatDateTime(t.created_date) : "",
        t.updated_date ? formatDateTime(t.updated_date) : "",
      ].map(escapeCSV));

      const csv = [headers.map(escapeCSV).join(","), ...rows.map((r) => r.join(","))].join("\n");

      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `relatorio-chamados-${client.name || client.id}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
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
        await base44.entities.SupportTicket.filter(
          { client_id: client.id },
          "-created_date",
          10000
        ),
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
    const selected = selectedTicketIds.length > 0
      ? tickets.filter((t) => selectedTicketIds.includes(t.id))
      : filteredTickets; // filtered tickets when no manual selection
    if (format === "pdf") await handleExportPDF(selected);
    else await handleExportCSV(selected);
  };

  const filteredTickets = applyFilters(tickets);

  const toggleTicketSelection = (id) => {
    setSelectedTicketIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    setSelectedTicketIds((prev) =>
      prev.length === filteredTickets.length && filteredTickets.length > 0 ? [] : filteredTickets.map((t) => t.id)
    );
  };

  const clearSelection = () => setSelectedTicketIds([]);

  return (
    <div className="bg-card rounded-xl border border-border p-6" data-tour="tickets-panel">
      <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// CHAMADOS</div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-heading font-bold text-foreground">Chamados de Suporte</h2>
        <div className="flex items-center gap-2">
          {canWriteTickets && (
            <a
              data-tour="tickets-whatsapp"
              href={base44.agents.getWhatsAppConnectURL("support_agent")}
              target="_blank"
              rel="noopener noreferrer"
              title="Assistente de abertura de chamado pelo WhatsApp. Salve o contato e sempre que precisar abrir um chamado, basta chamar por aqui — sem precisar entrar no painel do site."
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-green-500 text-green-700 text-sm font-semibold hover:bg-green-50 transition-colors cursor-help"
            >
              <WhatsAppIcon className="w-4 h-4" />
              Agente de IA
            </a>
          )}
          {canWriteTickets && (
            <button
              data-tour="tickets-new"
              onClick={onOpenNewTicket}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Novo Chamado
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-2 mb-4" data-tour="tickets-navigation">
        <button
          onClick={() => setActiveTab("open")}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
            activeTab === "open" ? "bg-primary text-white" : "bg-secondary text-foreground/60 hover:text-primary"
          }`}
        >
          Abertos ({filteredOpen.length})
        </button>
        <button
          onClick={() => setActiveTab("resolved")}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
            activeTab === "resolved" ? "bg-primary text-white" : "bg-secondary text-foreground/60 hover:text-primary"
          }`}
        >
          Resolvidos ({filteredResolved.length})
        </button>
        <div className="relative flex-1 max-w-xs ml-auto">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground/40" />
          <input
            data-tour="tickets-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar chamados..."
            className="w-full h-8 pl-8 pr-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-foreground/40 hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          data-tour="tickets-filters"
          onClick={() => setShowFilters((v) => !v)}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors inline-flex items-center gap-1.5 ${
            showFilters || hasActiveFilters ? "bg-primary/10 text-primary border border-primary/20" : "bg-secondary text-foreground/60 hover:text-primary"
          }`}
        >
          <Filter className="w-4 h-4" />
          Filtros
          {(hasActiveFilters || selectedTicketIds.length > 0) && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold">
              {[filterStatus !== "all", filterUser !== "all", filterStartDate, filterEndDate, searchQuery.trim(), selectedTicketIds.length > 0].filter(Boolean).length}
            </span>
          )}
        </button>
        <div className="relative">
          <button
            onClick={() => setShowExportMenu((v) => !v)}
            disabled={exporting || tickets.length === 0}
            className="px-4 py-1.5 rounded-md text-sm font-medium transition-colors inline-flex items-center gap-1.5 bg-secondary text-foreground/60 hover:text-primary disabled:opacity-50"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Baixar
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          {showExportMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)} />
              <div className="absolute right-0 mt-1 z-50 w-56 bg-popover rounded-lg border border-border shadow-lg overflow-hidden">
                <div className="px-3 py-2 bg-secondary/50 border-b border-border">
                  <p className="text-xs font-semibold text-foreground/70">
                    {selectedTicketIds.length > 0
                      ? `${selectedTicketIds.length} chamado(s) selecionado(s)`
                      : "Todos os chamados"}
                  </p>
                </div>
                <button
                  onClick={() => handleExport("pdf")}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-secondary/50 transition-colors text-left"
                >
                  <FileText className="w-4 h-4 text-primary" />
                  Relatório PDF
                </button>
                <button
                  onClick={() => handleExport("csv")}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-foreground hover:bg-secondary/50 transition-colors text-left"
                >
                  <Download className="w-4 h-4 text-primary" />
                  Exportar CSV
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {showFilters && (
        <div className="mb-4 p-4 rounded-lg border border-border bg-secondary/30 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground/70 uppercase tracking-wide">Filtrar chamados</span>
            {hasActiveFilters && (
              <button onClick={clearFilters} className="inline-flex items-center gap-1 text-xs text-foreground/50 hover:text-destructive transition-colors">
                <X className="w-3 h-3" /> Limpar
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-foreground/60 mb-1">Status</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              >
                <option value="all">Todos</option>
                <option value="open">Aberto</option>
                <option value="in_progress">Em Andamento</option>
                <option value="reopened">Reaberto</option>
                <option value="resolved">Resolvido</option>
                <option value="closed">Fechado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground/60 mb-1">Usuário</label>
              <select
                value={filterUser}
                onChange={(e) => setFilterUser(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              >
                <option value="all">Todos</option>
                {uniqueUsers.map((u) => (
                  <option key={u.email} value={u.email}>{u.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground/60 mb-1">Data inicial</label>
              <input
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground/60 mb-1">Data final</label>
              <input
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              />
            </div>
          </div>

          {/* Ticket selection for report */}
          <div className="pt-3 border-t border-border">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-foreground/70 uppercase tracking-wide">
                Selecionar chamados para o relatório
              </span>
              <div className="flex items-center gap-3">
                {selectedTicketIds.length > 0 && (
                  <button onClick={clearSelection} className="inline-flex items-center gap-1 text-xs text-foreground/50 hover:text-destructive transition-colors">
                    <X className="w-3 h-3" /> Limpar seleção
                  </button>
                )}
                <button
                  onClick={toggleSelectAll}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {selectedTicketIds.length === filteredTickets.length && filteredTickets.length > 0 ? (
                    <><CheckSquare className="w-3.5 h-3.5" /> Desmarcar todos</>
                  ) : (
                    <><Square className="w-3.5 h-3.5" /> Selecionar todos</>
                  )}
                </button>
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
              {filteredTickets.length === 0 ? (
                <p className="text-xs text-foreground/40 text-center py-4">Nenhum chamado encontrado com os filtros aplicados.</p>
              ) : filteredTickets.map((t) => {
                const isSelected = selectedTicketIds.includes(t.id);
                return (
                  <label
                    key={t.id}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-md border cursor-pointer transition-colors ${
                      isSelected ? "border-primary bg-primary/5" : "border-border hover:border-primary/30"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTicketSelection(t.id)}
                      className="shrink-0"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-primary" />
                      ) : (
                        <Square className="w-4 h-4 text-foreground/30" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {t.ticket_number && (
                          <span className="font-mono-tech text-xs text-primary font-semibold shrink-0">{t.ticket_number}</span>
                        )}
                        <span className="text-sm text-foreground truncate">{t.subject}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-foreground/50 mt-0.5">
                        <span>{t.category}</span>
                        <span>·</span>
                        <span>{STATUS_CONFIG[t.status]?.label || t.status}</span>
                        <span>·</span>
                        <span>{formatDate(t.created_date)}</span>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
            <p className="text-xs text-foreground/40 mt-2">
              {selectedTicketIds.length > 0
                ? `${selectedTicketIds.length} de ${filteredTickets.length} chamado(s) selecionado(s). Clique em "Baixar" para exportar.`
                : filteredTickets.length > 0
                ? `Nenhum chamado selecionado — o relatório incluirá todos os ${filteredTickets.length} chamado(s) filtrado(s).`
                : "Ajuste os filtros para ver chamados."}
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-10 text-sm text-foreground/50">Carregando chamados...</div>
      ) : displayed.length === 0 ? (
        <div className="text-center py-10">
          <LifeBuoy className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
          <p className="text-sm text-foreground/50">
            Nenhum chamado {activeTab === "open" ? "aberto" : "resolvido"}.
          </p>
        </div>
      ) : (
        <div className="space-y-2" data-tour="tickets-list">
          {displayed.map((ticket) => (
            <button
              key={ticket.id}
              data-tour="ticket-open"
              onClick={() => setSelectedTicket(ticket)}
              className="w-full flex items-center justify-between gap-3 rounded-lg border border-border p-4 hover:border-primary/30 hover:shadow-sm transition-all text-left"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    {ticket.ticket_number && (
                      <span className="font-mono-tech text-xs text-primary font-semibold shrink-0">
                        {ticket.ticket_number}
                      </span>
                    )}
                    {(ticket[unreadField] || 0) > 0 && (
                      <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-blue-600 text-white text-[10px] font-bold shrink-0">
                        {ticket[unreadField]}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-foreground truncate">{ticket.subject}</div>
                  <div className="flex items-center gap-2 text-xs text-foreground/50 mt-0.5">
                    <span>{ticket.category}</span>
                    <span>·</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatDate(ticket.created_date)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {isTicketScheduled(ticket) && (
                  <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium bg-indigo-100 text-indigo-700">
                    <CalendarClock className="w-3 h-3" />
                    Agendado {formatDate(ticket.scheduled_date)}
                  </span>
                )}
                {ticket.service_type && SERVICE_TYPE_CONFIG[ticket.service_type] && (
                  <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${SERVICE_TYPE_CONFIG[ticket.service_type].className}`}>
                    {(() => { const Icon = SERVICE_TYPE_CONFIG[ticket.service_type].icon; return <Icon className="w-3 h-3" />; })()}
                    {SERVICE_TYPE_CONFIG[ticket.service_type].label}
                  </span>
                )}
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${PRIORITY_CONFIG[ticket.priority] || ""}`}>
                  {ticket.priority}
                </span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_CONFIG[ticket.status]?.className || ""}`}>
                  {STATUS_CONFIG[ticket.status]?.label || ticket.status}
                </span>
                <ChevronRight className="w-4 h-4 text-foreground/30" />
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedTicket && (
        <TicketConversation
          ticket={selectedTicket}
          client={client}
          onClose={() => {
            setSelectedTicket(null);
            loadTickets();
          }}
        />
      )}
    </div>
  );
}