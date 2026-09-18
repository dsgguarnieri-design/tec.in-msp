import React, { useState, useEffect, useMemo, useCallback, Suspense, lazy } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { ArrowUp, ArrowDown, Clock, ListOrdered, Loader2, AlertTriangle, History, Trash2, AlertCircle, ChevronLeft, ChevronRight, RefreshCw, Plus, MapPin, Monitor, CalendarClock } from "lucide-react";
import TicketTimer from "@/components/tecin/TicketTimer";
import { toUTCTime, formatDate } from "@/utils/formatDate";
import { isTicketOverSla, getClientSlaMs, isTicketScheduled } from "@/utils/ticketSla";
import { useDemoFilter } from "@/contexts/DemoModeContext";

const AdminCreateTicketForm = lazy(() => import("@/components/tecin/AdminCreateTicketForm"));
const TicketConversation = lazy(() => import("@/components/tecin/TicketConversation"));
const ServiceHistory = lazy(() => import("@/components/tecin/ServiceHistory"));

const ModalFallback = () => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm">
    <Loader2 className="w-6 h-6 animate-spin text-white" />
  </div>
);

const PRIORITY_WEIGHT = { "Crítica": 4, "Alta": 3, "Média": 2, "Baixa": 1 };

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

function timeElapsed(dateStr) {
  const utcTime = toUTCTime(dateStr);
  const diff = Date.now() - (utcTime || 0);
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}min`;
  return `${minutes}min`;
}

export default function ServiceQueuePanel() {
  const { user } = useAuth();
  const unreadField = user?.role === "admin" ? "unread_count_admin" : (user?.role === "gestor" || user?.role === "tecnico") ? "unread_count_gestor" : "unread_count_client";
  const [tickets, setTickets] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [movingId, setMovingId] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(0);
  const [avgRating, setAvgRating] = useState(null);
  const [totalRatings, setTotalRatings] = useState(0);
  const [showCreateTicket, setShowCreateTicket] = useState(false);
  const demoFilter = useDemoFilter();

  const loadAll = useCallback(async () => {
    try {
      const [openTix, inProgressTix, reopenedTix, clientList] = await Promise.all([
        base44.entities.SupportTicket.filter({ ...demoFilter, status: "open" }, "-created_date", 100),
        base44.entities.SupportTicket.filter({ ...demoFilter, status: "in_progress" }, "-created_date", 100),
        base44.entities.SupportTicket.filter({ ...demoFilter, status: "reopened" }, "-created_date", 100),
        base44.entities.Client.filter(demoFilter, "-updated_date", 100),
      ]);
      setTickets([...openTix, ...inProgressTix, ...reopenedTix]);
      setClients(clientList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(demoFilter)]);

  const loadRatings = useCallback(async () => {
    try {
      const [resolved, closed] = await Promise.all([
        base44.entities.SupportTicket.filter({ ...demoFilter, status: "resolved" }, "-updated_date", 100),
        base44.entities.SupportTicket.filter({ ...demoFilter, status: "closed" }, "-updated_date", 100),
      ]);
      const rated = [...resolved, ...closed].filter(t => t.satisfaction_rating != null);
      if (rated.length > 0) {
        const sum = rated.reduce((acc, t) => acc + t.satisfaction_rating, 0);
        setAvgRating(sum / rated.length);
        setTotalRatings(rated.length);
      } else {
        setAvgRating(null);
        setTotalRatings(0);
      }
    } catch (err) {
      console.error(err);
    }
  }, [JSON.stringify(demoFilter)]);

  useEffect(() => { loadAll(); loadRatings(); }, [loadAll, loadRatings]);

  useEffect(() => {
    const unsub = base44.entities.SupportTicket.subscribe(() => { loadAll(); loadRatings(); });
    return unsub;
  }, [loadAll, loadRatings]);

  useEffect(() => {
    const pendingTicketId = window.localStorage.getItem("sentix-open-ticket");
    if (!pendingTicketId || !tickets.length) return;
    const pendingTicket = tickets.find((item) => item.id === pendingTicketId);
    if (!pendingTicket) return;
    window.localStorage.removeItem("sentix-open-ticket");
    setSelectedTicket(pendingTicket);
  }, [tickets]);

  const clientMap = useMemo(() => {
    const map = {};
    clients.forEach(c => { map[c.id] = c; });
    return map;
  }, [clients]);

  const sorted = useMemo(() => {
    return [...tickets].sort((a, b) => {
      // Chamados com execução agendada para o futuro ficam no fim da fila,
      // ordenados pela data agendada — não disputam prioridade com os ativos.
      const aScheduled = isTicketScheduled(a);
      const bScheduled = isTicketScheduled(b);
      if (aScheduled !== bScheduled) return aScheduled ? 1 : -1;
      if (aScheduled) return new Date(a.scheduled_date) - new Date(b.scheduled_date);
      const aOrder = a.queue_order ?? Infinity;
      const bOrder = b.queue_order ?? Infinity;
      if (aOrder !== bOrder) return aOrder - bOrder;
      const aWeight = PRIORITY_WEIGHT[a.priority] || 0;
      const bWeight = PRIORITY_WEIGHT[b.priority] || 0;
      if (aWeight !== bWeight) return bWeight - aWeight;
      return new Date(a.created_date) - new Date(b.created_date);
    });
  }, [tickets]);

  const handleMove = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sorted.length) return;

    const current = sorted[index];
    const target = sorted[targetIndex];
    setMovingId(current.id);

    try {
      const newOrder = [...sorted];
      [newOrder[index], newOrder[targetIndex]] = [newOrder[targetIndex], newOrder[index]];
      await Promise.all(
        newOrder.map((t, i) => base44.entities.SupportTicket.update(t.id, { queue_order: i }))
      );
    } catch (err) {
      console.error(err);
    } finally {
      setMovingId(null);
    }
  };

  const isOverSLA = (ticket) => {
    const client = clientMap[ticket.client_id];
    return isTicketOverSla(ticket, getClientSlaMs(client));
  };

  const totalPages = Math.ceil(sorted.length / pageSize);
  const clampedPage = Math.min(currentPage, Math.max(0, totalPages - 1));
  const pagedTickets = sorted.slice(clampedPage * pageSize, clampedPage * pageSize + pageSize);
  const slaCount = sorted.filter(isOverSLA).length;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await base44.entities.SupportTicket.delete(deleteTarget.id);
    } catch (err) {
      console.error(err);
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      loadAll();
    }
  };

  return (
    <div className="bg-card rounded-xl border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <ListOrdered className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-heading font-bold text-foreground">Fila de Atendimentos</h2>
          <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
            {sorted.length}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {slaCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-destructive/10 text-destructive font-semibold">
              <AlertTriangle className="w-3 h-3" />
              {slaCount} SLA excedido{slaCount > 1 ? "s" : ""}
            </span>
          )}
          <button
            onClick={() => { setPageSize(pageSize === 10 ? 20 : 10); setCurrentPage(0); }}
            className="hidden sm:inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-md border border-border text-foreground/70 hover:border-primary hover:text-primary font-medium transition-colors"
            title={pageSize === 10 ? "Mostrar 20 por página" : "Voltar para 10 por página"}
          >
            {pageSize === 10 ? "20/página" : "10/página"}
          </button>
          <button
            onClick={() => setShowCreateTicket(true)}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-primary text-white hover:bg-primary/90 font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Chamado
          </button>
          <button
            onClick={() => setShowHistory(true)}
            className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-border text-foreground/70 hover:border-primary hover:text-primary font-medium transition-colors"
          >
            <History className="w-3.5 h-3.5" />
            Histórico
          </button>
        </div>
      </div>

      {avgRating !== null && (
        <div className="flex items-center gap-2 mb-4 px-4 py-2.5 rounded-lg bg-secondary/30 border border-border">
          <span className="text-sm font-semibold text-foreground/70">Nível de Atendimento:</span>
          <span className="text-lg">
            {avgRating >= 4.5 ? "🤩" : avgRating >= 3.5 ? "😊" : avgRating >= 2.5 ? "😐" : avgRating >= 1.5 ? "😕" : "😠"}
          </span>
          <span className="text-sm font-bold text-foreground">{avgRating.toFixed(1)}</span>
          <span className="text-xs text-foreground/50">/ 5.0</span>
          <span className="text-xs text-foreground/40 ml-1">({totalRatings} {totalRatings === 1 ? "avaliação" : "avaliações"})</span>
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-sm text-foreground/50">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-foreground/30" />
          Carregando fila...
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-center py-8">
          <ListOrdered className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
          <p className="text-sm text-foreground/50">Nenhum chamado na fila no momento.</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
          {pagedTickets.map((ticket, index) => {
            const client = clientMap[ticket.client_id];
            const overSLA = isOverSLA(ticket);
            const ticketScheduled = isTicketScheduled(ticket);
            const globalIndex = clampedPage * pageSize + index;
            const serviceType = SERVICE_TYPE_CONFIG[String(ticket.service_type || "").toLowerCase()];
            const ServiceTypeIcon = serviceType?.icon;
            return (
              <div
                key={ticket.id}
                className={`flex items-center gap-3 rounded-lg border p-3 transition-colors ${
                  overSLA ? "border-destructive/30 bg-destructive/5" : "border-border hover:border-primary/20"
                }`}
              >
                {/* Position + move buttons */}
                {ticketScheduled ? (
                  /* Chamados agendados não podem ser reordenados manualmente:
                     a posição na fila segue a data agendada. */
                  <div className="flex flex-col items-center gap-0.5 shrink-0" title="Posição definida pela data agendada">
                    <CalendarClock className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="text-xs font-mono-tech font-bold text-foreground/60 w-5 text-center">
                      {globalIndex + 1}
                    </span>
                  </div>
                ) : (
                <div className="flex flex-col items-center gap-0.5 shrink-0">
                  <button
                    onClick={() => handleMove(globalIndex, -1)}
                    disabled={globalIndex === 0 || movingId !== null}
                    className="p-0.5 rounded hover:bg-secondary disabled:opacity-20 transition-colors"
                    title="Mover para cima"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-mono-tech font-bold text-foreground/60 w-5 text-center">
                    {globalIndex + 1}
                  </span>
                  <button
                    onClick={() => handleMove(globalIndex, 1)}
                    disabled={globalIndex === sorted.length - 1 || movingId !== null}
                    className="p-0.5 rounded hover:bg-secondary disabled:opacity-20 transition-colors"
                    title="Mover para baixo"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                )}

                {/* Priority badge */}
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${PRIORITY_CONFIG[ticket.priority] || ""}`}>
                  {ticket.priority}
                </span>

                {/* Service type badge */}
                {serviceType && ServiceTypeIcon && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${serviceType.className}`}
                    title={`Atendimento ${serviceType.label.toLowerCase()}`}
                  >
                    <ServiceTypeIcon className="w-3 h-3" />
                    {serviceType.label}
                  </span>
                )}

                {/* Agendado badge */}
                {isTicketScheduled(ticket) && (
                  <span
                    className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold bg-indigo-100 text-indigo-700 border border-indigo-200 shrink-0"
                    title={`Agendado para ${formatDate(ticket.scheduled_date)} — o SLA conta a partir desta data`}
                  >
                    <CalendarClock className="w-3 h-3" />
                    {`${new Date(ticket.scheduled_date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} ${new Date(ticket.scheduled_date).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`}
                  </span>
                )}

                {/* Reincidente badge */}
                {ticket.status === "reopened" && (
                  <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-700 border border-amber-200 shrink-0">
                    <RefreshCw className="w-3 h-3" />
                    Reincidente
                  </span>
                )}

                {/* Ticket info - clickable */}
                <button
                  onClick={() => setSelectedTicket(ticket)}
                  className="min-w-0 flex-1 text-left hover:opacity-80 transition-opacity"
                >
                  <div className="flex items-center gap-2">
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
                    <span className="text-sm font-medium text-foreground truncate">{ticket.subject}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-foreground/50 mt-0.5">
                    {client && <span className="truncate">{client.name}</span>}
                    {client && <span>·</span>}
                    <span className={`flex items-center gap-0.5 ${overSLA ? "text-destructive font-semibold" : ""}`}>
                      <Clock className="w-3 h-3" />
                      {timeElapsed(ticket.created_date)}
                    </span>
                    {overSLA && <span className="text-destructive font-semibold">· SLA</span>}
                  </div>
                </button>

                {/* Delete button */}
                <button
                  onClick={() => setDeleteTarget(ticket)}
                  className="p-1.5 rounded-md text-foreground/30 hover:text-destructive hover:bg-destructive/5 transition-colors shrink-0"
                  title="Excluir chamado"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>

                {/* Service timer */}
                <TicketTimer ticket={ticket} />
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4 pt-3 border-t border-border">
          <button
            onClick={() => setCurrentPage(Math.max(0, clampedPage - 1))}
            disabled={clampedPage === 0}
            className="p-1.5 rounded-md border border-border hover:border-primary hover:text-primary transition-colors disabled:opacity-30"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {Array.from({ length: totalPages }, (_, i) => (
            <button
              key={i}
              onClick={() => setCurrentPage(i)}
              className={`w-7 h-7 rounded-md text-xs font-semibold transition-colors ${
                i === clampedPage
                  ? "bg-primary text-white"
                  : "border border-border text-foreground/60 hover:border-primary hover:text-primary"
              }`}
            >
              {i + 1}
            </button>
          ))}
          <button
            onClick={() => setCurrentPage(Math.min(totalPages - 1, clampedPage + 1))}
            disabled={clampedPage === totalPages - 1}
            className="p-1.5 rounded-md border border-border hover:border-primary hover:text-primary transition-colors disabled:opacity-30"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {selectedTicket && (
        <Suspense fallback={<ModalFallback />}>
          <TicketConversation
            ticket={selectedTicket}
            client={clientMap[selectedTicket.client_id]}
            onClose={() => {
              setSelectedTicket(null);
              loadAll();
            }}
          />
        </Suspense>
      )}

      {showCreateTicket && (
        <Suspense fallback={<ModalFallback />}>
          <AdminCreateTicketForm
            clients={clients}
            onClose={() => setShowCreateTicket(false)}
            onTicketCreated={() => { setShowCreateTicket(false); loadAll(); }}
          />
        </Suspense>
      )}

      {showHistory && (
        <Suspense fallback={<ModalFallback />}>
          <ServiceHistory
            clients={clients}
            onClose={() => {
              setShowHistory(false);
              loadAll();
            }}
          />
        </Suspense>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md bg-card rounded-2xl border border-border shadow-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="p-2 rounded-full bg-destructive/10 shrink-0">
                <AlertCircle className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <h3 className="text-base font-heading font-bold text-foreground">Excluir chamado</h3>
                <p className="text-sm text-foreground/60 mt-1">
                  Tem certeza que deseja excluir permanentemente o chamado{" "}
                  {deleteTarget.ticket_number && (
                    <span className="font-mono-tech text-primary font-semibold">{deleteTarget.ticket_number}</span>
                  )}{" "}
                  "{deleteTarget.subject}"? Esta ação não pode ser desfeita.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 text-sm rounded-md border border-border text-foreground/70 hover:bg-secondary transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm rounded-md bg-destructive text-white font-semibold hover:bg-destructive/90 transition-colors disabled:opacity-50"
              >
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}