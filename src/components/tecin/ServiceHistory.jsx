import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { History, Loader2, X, Clock, Timer as TimerIcon, Search } from "lucide-react";
import TicketConversation from "@/components/tecin/TicketConversation";
import { formatDateTime as formatDateUtil } from "@/utils/formatDate";
import { useDemoFilter } from "@/contexts/DemoModeContext";

const STATUS_CONFIG = {
  resolved: { label: "Resolvido", className: "bg-green-100 text-green-700" },
  closed: { label: "Fechado", className: "bg-slate-100 text-slate-500" },
  reopened: { label: "Reaberto", className: "bg-amber-100 text-amber-700" },
};

const PRIORITY_CONFIG = {
  "Baixa": "bg-slate-100 text-slate-600",
  "Média": "bg-blue-100 text-blue-700",
  "Alta": "bg-orange-100 text-orange-700",
  "Crítica": "bg-red-100 text-red-700",
};

function formatBillable(ms) {
  if (!ms || ms <= 0) return "—";
  const hours = ms / 3600000;
  const h = Math.floor(hours);
  const half = (hours - h) >= 0.5;
  return half ? `${h + 0.5}h` : `${h}h`;
}

function formatDate(dateStr) {
  return formatDateUtil(dateStr);
}

export default function ServiceHistory({ clients, onClose }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [search, setSearch] = useState("");

  const demoFilter = useDemoFilter();
  const loadHistory = useCallback(async () => {
    try {
      const [resolvedTix, closedTix] = await Promise.all([
        base44.entities.SupportTicket.filter({ ...demoFilter, status: "resolved" }, "-created_date", 200),
        base44.entities.SupportTicket.filter({ ...demoFilter, status: "closed" }, "-created_date", 200),
      ]);
      setTickets([...resolvedTix, ...closedTix].sort((a, b) => new Date(b.created_date) - new Date(a.created_date)));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(demoFilter)]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const clientMap = useMemo(() => {
    const map = {};
    clients.forEach(c => { map[c.id] = c; });
    return map;
  }, [clients]);

  const filtered = useMemo(() => {
    if (!search.trim()) return tickets;
    const q = search.toLowerCase();
    return tickets.filter(t => {
      const client = clientMap[t.client_id];
      return (
        t.subject?.toLowerCase().includes(q) ||
        t.ticket_number?.toLowerCase().includes(q) ||
        client?.name?.toLowerCase().includes(q) ||
        t.opened_by_name?.toLowerCase().includes(q) ||
        t.opened_by_email?.toLowerCase().includes(q)
      );
    });
  }, [tickets, search, clientMap]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-card rounded-2xl border border-border shadow-xl flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-primary" />
            <h3 className="text-lg font-heading font-bold text-foreground">Histórico de Atendimentos</h3>
            <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
              {filtered.length}
            </span>
          </div>
          <button onClick={onClose} className="p-2 rounded-md hover:bg-secondary transition-colors shrink-0">
            <X className="w-5 h-5 text-foreground/50" />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 py-3 border-b border-border bg-secondary/10 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-foreground/40" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por chamado, empresa, solicitante..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="text-center py-8 text-sm text-foreground/50">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-foreground/30" />
              Carregando histórico...
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-8">
              <History className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
              <p className="text-sm text-foreground/50">Nenhum atendimento finalizado.</p>
            </div>
          ) : (
            filtered.map((ticket) => {
              const client = clientMap[ticket.client_id];
              return (
                <button
                  key={ticket.id}
                  onClick={() => setSelectedTicket(ticket)}
                  className="w-full flex items-center gap-3 rounded-lg border border-border hover:border-primary/30 p-3 transition-colors text-left"
                >
                  {/* Priority badge */}
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${PRIORITY_CONFIG[ticket.priority] || ""}`}>
                    {ticket.priority}
                  </span>

                  {/* Status badge */}
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${STATUS_CONFIG[ticket.status]?.className || ""}`}>
                    {STATUS_CONFIG[ticket.status]?.label || ticket.status}
                  </span>

                  {/* Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {ticket.ticket_number && (
                        <span className="font-mono-tech text-xs text-primary font-semibold shrink-0">
                          {ticket.ticket_number}
                        </span>
                      )}
                      <span className="text-sm font-medium text-foreground truncate">{ticket.subject}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-foreground/50 mt-0.5">
                      {client && <span className="truncate">{client.name}</span>}
                      {client && <span>·</span>}
                      <span className="flex items-center gap-0.5">
                        <Clock className="w-3 h-3" />
                        {formatDate(ticket.created_date)}
                      </span>
                    </div>
                  </div>

                  {/* Billable */}
                  {ticket.billable_time_ms > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold bg-green-600 text-white shrink-0">
                      <TimerIcon className="w-3 h-3" />
                      {formatBillable(ticket.billable_time_ms)}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {selectedTicket && (
        <TicketConversation
          ticket={selectedTicket}
          client={clientMap[selectedTicket.client_id]}
          onClose={() => {
            setSelectedTicket(null);
            loadHistory();
          }}
        />
      )}
    </div>
  );
}