import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { ArrowUp, ArrowDown, Clock, ListOrdered, Loader2, AlertTriangle, History, Trash2, AlertCircle, RefreshCw, Plus } from "lucide-react";
import TicketTimer from "@/components/tecin/TicketTimer";
import TicketConversation from "@/components/tecin/TicketConversation";
import ServiceHistory from "@/components/tecin/ServiceHistory";
import AdminCreateTicketForm from "@/components/tecin/AdminCreateTicketForm";

const PRIORITY_WEIGHT = { "Crítica": 4, "Alta": 3, "Média": 2, "Baixa": 1 };
const PRIORITY_CONFIG = {
  "Baixa": "bg-slate-100 text-slate-600",
  "Média": "bg-blue-100 text-blue-700",
  "Alta": "bg-orange-100 text-orange-700",
  "Crítica": "bg-red-100 text-red-700",
};
const SLA_THRESHOLDS = { "Crítica": 3600000, "Alta": 14400000, "Média": 86400000, "Baixa": Infinity };

function timeElapsed(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}min`;
  return `${minutes}min`;
}

export default function MobileServiceQueue() {
  const [tickets, setTickets] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [movingId, setMovingId] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [avgRating, setAvgRating] = useState(null);
  const [totalRatings, setTotalRatings] = useState(0);
  const [showCreateTicket, setShowCreateTicket] = useState(false);
  const pageSize = 10;

  const loadAll = useCallback(async () => {
    try {
      const [openTix, inProgressTix, reopenedTix, clientList] = await Promise.all([
        base44.entities.SupportTicket.filter({ status: "open" }, "-created_date", 200),
        base44.entities.SupportTicket.filter({ status: "in_progress" }, "-created_date", 200),
        base44.entities.SupportTicket.filter({ status: "reopened" }, "-created_date", 200),
        base44.entities.Client.list("-updated_date", 200),
      ]);
      setTickets([...openTix, ...inProgressTix, ...reopenedTix]);
      setClients(clientList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRatings = useCallback(async () => {
    try {
      const [resolved, closed] = await Promise.all([
        base44.entities.SupportTicket.filter({ status: "resolved" }, "-updated_date", 500),
        base44.entities.SupportTicket.filter({ status: "closed" }, "-updated_date", 500),
      ]);
      const rated = [...resolved, ...closed].filter(t => t.satisfaction_rating != null);
      if (rated.length > 0) {
        setAvgRating(rated.reduce((acc, t) => acc + t.satisfaction_rating, 0) / rated.length);
        setTotalRatings(rated.length);
      } else {
        setAvgRating(null); setTotalRatings(0);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => { loadAll(); loadRatings(); }, [loadAll, loadRatings]);
  useEffect(() => {
    const unsub = base44.entities.SupportTicket.subscribe(() => { loadAll(); loadRatings(); });
    return unsub;
  }, [loadAll, loadRatings]);

  const clientMap = useMemo(() => {
    const map = {}; clients.forEach(c => { map[c.id] = c; }); return map;
  }, [clients]);

  const sorted = useMemo(() => {
    return [...tickets].sort((a, b) => {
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
    setMovingId(current.id);
    try {
      const newOrder = [...sorted];
      [newOrder[index], newOrder[targetIndex]] = [newOrder[targetIndex], newOrder[index]];
      const updates = newOrder.map((t, i) => ({ id: t.id, queue_order: i }));
      await base44.entities.SupportTicket.bulkUpdate(updates);
    } catch (err) {
      console.error(err);
    } finally {
      setMovingId(null);
    }
  };

  const isOverSLA = (ticket) => {
    const threshold = SLA_THRESHOLDS[ticket.priority] || Infinity;
    return (Date.now() - new Date(ticket.created_date).getTime()) > threshold;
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
      setDeleting(false); setDeleteTarget(null); loadAll();
    }
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-0.5">// FILA</div>
          <h1 className="text-xl font-heading font-bold text-foreground">Atendimentos</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowCreateTicket(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-primary text-white text-xs font-medium">
            <Plus className="w-3.5 h-3.5" /> Novo
          </button>
          <button onClick={() => setShowHistory(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-border text-foreground/70 text-xs font-medium">
            <History className="w-3.5 h-3.5" /> Histórico
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-primary/10 text-primary font-semibold">
          <ListOrdered className="w-3 h-3" /> {sorted.length} na fila
        </span>
        {slaCount > 0 && (
          <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-destructive/10 text-destructive font-semibold">
            <AlertTriangle className="w-3 h-3" /> {slaCount} SLA
          </span>
        )}
      </div>

      {avgRating !== null && (
        <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-lg bg-secondary/30 border border-border">
          <span className="text-sm font-semibold text-foreground/70">Atendimento:</span>
          <span className="text-base">{avgRating >= 4.5 ? "🤩" : avgRating >= 3.5 ? "😊" : avgRating >= 2.5 ? "😐" : avgRating >= 1.5 ? "😕" : "😠"}</span>
          <span className="text-sm font-bold text-foreground">{avgRating.toFixed(1)}</span>
          <span className="text-xs text-foreground/50">/ 5.0 ({totalRatings})</span>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-foreground/50">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-foreground/30" /> Carregando...
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-center py-12">
          <ListOrdered className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
          <p className="text-sm text-foreground/50">Fila vazia.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {pagedTickets.map((ticket, index) => {
            const client = clientMap[ticket.client_id];
            const overSLA = isOverSLA(ticket);
            const globalIndex = clampedPage * pageSize + index;
            return (
              <div key={ticket.id} className={`rounded-lg border p-3 ${overSLA ? "border-destructive/30 bg-destructive/5" : "border-border bg-white"}`}>
                <div className="flex items-center gap-2 mb-2">
                  {/* Move buttons */}
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button onClick={() => handleMove(globalIndex, -1)} disabled={globalIndex === 0 || movingId !== null} className="p-0.5 disabled:opacity-20">
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-mono-tech font-bold text-foreground/60 text-center">{globalIndex + 1}</span>
                    <button onClick={() => handleMove(globalIndex, 1)} disabled={globalIndex === sorted.length - 1 || movingId !== null} className="p-0.5 disabled:opacity-20">
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${PRIORITY_CONFIG[ticket.priority] || ""}`}>{ticket.priority}</span>
                  {ticket.status === "reopened" && (
                    <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-700 border border-amber-200 shrink-0">
                      <RefreshCw className="w-2.5 h-2.5" /> Reincidente
                    </span>
                  )}
                  <button onClick={() => setSelectedTicket(ticket)} className="min-w-0 flex-1 text-left">
                    <div className="flex items-center gap-1.5">
                      {ticket.ticket_number && <span className="font-mono-tech text-[10px] text-primary font-semibold shrink-0">{ticket.ticket_number}</span>}
                      <span className="text-sm font-medium text-foreground truncate">{ticket.subject}</span>
                    </div>
                  </button>
                  <button onClick={() => setDeleteTarget(ticket)} className="p-1.5 text-foreground/30 shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 pl-7">
                  <div className="flex items-center gap-1.5 text-[10px] text-foreground/50 min-w-0">
                    {client && <span className="truncate">{client.name}</span>}
                    {client && <span>·</span>}
                    <span className={`flex items-center gap-0.5 ${overSLA ? "text-destructive font-semibold" : ""}`}>
                      <Clock className="w-2.5 h-2.5" />{timeElapsed(ticket.created_date)}
                    </span>
                    {overSLA && <span className="text-destructive font-semibold">· SLA</span>}
                  </div>
                  <TicketTimer ticket={ticket} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <button onClick={() => setCurrentPage(Math.max(0, clampedPage - 1))} disabled={clampedPage === 0} className="px-3 py-1.5 rounded-md border border-border text-sm disabled:opacity-30">Anterior</button>
          <span className="text-sm text-foreground/60">{clampedPage + 1}/{totalPages}</span>
          <button onClick={() => setCurrentPage(Math.min(totalPages - 1, clampedPage + 1))} disabled={clampedPage === totalPages - 1} className="px-3 py-1.5 rounded-md border border-border text-sm disabled:opacity-30">Próximo</button>
        </div>
      )}

      {showCreateTicket && (
        <AdminCreateTicketForm
          clients={clients}
          onClose={() => setShowCreateTicket(false)}
          onTicketCreated={() => { setShowCreateTicket(false); loadAll(); }}
        />
      )}

      {selectedTicket && (
        <TicketConversation ticket={selectedTicket} client={clientMap[selectedTicket.client_id]} onClose={() => { setSelectedTicket(null); loadAll(); }} />
      )}
      {showHistory && <ServiceHistory clients={clients} onClose={() => { setShowHistory(false); loadAll(); }} />}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4" onClick={() => !deleting && setDeleteTarget(null)}>
          <div className="w-full max-w-sm bg-white rounded-2xl border border-border shadow-xl p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-start gap-3 mb-4">
              <div className="p-2 rounded-full bg-destructive/10 shrink-0"><AlertCircle className="w-5 h-5 text-destructive" /></div>
              <div>
                <h3 className="text-base font-heading font-bold text-foreground">Excluir chamado</h3>
                <p className="text-sm text-foreground/60 mt-1">Excluir "{deleteTarget.subject}"? Esta ação não pode ser desfeita.</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} disabled={deleting} className="px-4 py-2 text-sm rounded-md border border-border text-foreground/70">Cancelar</button>
              <button onClick={handleDelete} disabled={deleting} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm rounded-md bg-destructive text-white font-semibold disabled:opacity-50">
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />} Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}