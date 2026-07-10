import React, { useState, useEffect, useMemo, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { ArrowUp, ArrowDown, Clock, ListOrdered, Loader2, AlertTriangle } from "lucide-react";

const PRIORITY_WEIGHT = { "Crítica": 4, "Alta": 3, "Média": 2, "Baixa": 1 };

const PRIORITY_CONFIG = {
  "Baixa": "bg-slate-100 text-slate-600",
  "Média": "bg-blue-100 text-blue-700",
  "Alta": "bg-orange-100 text-orange-700",
  "Crítica": "bg-red-100 text-red-700",
};

const SLA_THRESHOLDS = {
  "Crítica": 1 * 3600000,
  "Alta": 4 * 3600000,
  "Média": 24 * 3600000,
  "Baixa": Infinity,
};

function timeElapsed(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}min`;
  return `${minutes}min`;
}

export default function ServiceQueuePanel() {
  const [tickets, setTickets] = useState([]);
  const [users, setUsers] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [movingId, setMovingId] = useState(null);
  const [assigningId, setAssigningId] = useState(null);

  const loadAll = useCallback(async () => {
    try {
      const [openTix, inProgressTix, usersRes, clientList] = await Promise.all([
        base44.entities.SupportTicket.filter({ status: "open" }, "-created_date", 200),
        base44.entities.SupportTicket.filter({ status: "in_progress" }, "-created_date", 200),
        base44.functions.invoke("listUsers", {}),
        base44.entities.Client.list("-updated_date", 200),
      ]);
      setTickets([...openTix, ...inProgressTix]);
      setUsers(usersRes.data?.users || []);
      setClients(clientList);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    const unsub = base44.entities.SupportTicket.subscribe(() => { loadAll(); });
    return unsub;
  }, [loadAll]);

  const clientMap = useMemo(() => {
    const map = {};
    clients.forEach(c => { map[c.id] = c; });
    return map;
  }, [clients]);

  const technicians = useMemo(() => {
    return users.filter(u => u.role === "admin" || u.role === "gestor");
  }, [users]);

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
    const target = sorted[targetIndex];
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

  const handleAssign = async (ticketId, technicianEmail) => {
    setAssigningId(ticketId);
    try {
      await base44.entities.SupportTicket.update(ticketId, {
        assigned_technician: technicianEmail || null,
      });
    } catch (err) {
      console.error(err);
    } finally {
      setAssigningId(null);
    }
  };

  const isOverSLA = (ticket) => {
    const threshold = SLA_THRESHOLDS[ticket.priority] || Infinity;
    return (Date.now() - new Date(ticket.created_date).getTime()) > threshold;
  };

  const slaCount = sorted.filter(isOverSLA).length;

  return (
    <div className="bg-white rounded-xl border border-border p-6 mb-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <ListOrdered className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-heading font-bold text-foreground">Fila de Atendimentos</h2>
          <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
            {sorted.length}
          </span>
        </div>
        {slaCount > 0 && (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-destructive/10 text-destructive font-semibold">
            <AlertTriangle className="w-3 h-3" />
            {slaCount} SLA excedido{slaCount > 1 ? "s" : ""}
          </span>
        )}
      </div>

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
          {sorted.map((ticket, index) => {
            const client = clientMap[ticket.client_id];
            const overSLA = isOverSLA(ticket);
            return (
              <div
                key={ticket.id}
                className={`flex items-center gap-3 rounded-lg border p-3 transition-colors ${
                  overSLA ? "border-destructive/30 bg-destructive/5" : "border-border hover:border-primary/20"
                }`}
              >
                {/* Position + move buttons */}
                <div className="flex flex-col items-center gap-0.5 shrink-0">
                  <button
                    onClick={() => handleMove(index, -1)}
                    disabled={index === 0 || movingId !== null}
                    className="p-0.5 rounded hover:bg-secondary disabled:opacity-20 transition-colors"
                    title="Mover para cima"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-mono-tech font-bold text-foreground/60 w-5 text-center">
                    {index + 1}
                  </span>
                  <button
                    onClick={() => handleMove(index, 1)}
                    disabled={index === sorted.length - 1 || movingId !== null}
                    className="p-0.5 rounded hover:bg-secondary disabled:opacity-20 transition-colors"
                    title="Mover para baixo"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Priority badge */}
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${PRIORITY_CONFIG[ticket.priority] || ""}`}>
                  {ticket.priority}
                </span>

                {/* Ticket info */}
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
                    <span className={`flex items-center gap-0.5 ${overSLA ? "text-destructive font-semibold" : ""}`}>
                      <Clock className="w-3 h-3" />
                      {timeElapsed(ticket.created_date)}
                    </span>
                    {overSLA && <span className="text-destructive font-semibold">· SLA</span>}
                  </div>
                </div>

                {/* Technician assignment */}
                <div className="shrink-0">
                  {assigningId === ticket.id ? (
                    <Loader2 className="w-4 h-4 animate-spin text-foreground/40" />
                  ) : (
                    <select
                      value={ticket.assigned_technician || ""}
                      onChange={(e) => handleAssign(ticket.id, e.target.value)}
                      className={`h-8 rounded-md border text-xs px-2 max-w-[140px] focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors cursor-pointer ${
                        ticket.assigned_technician
                          ? "border-primary/30 bg-primary/5 text-primary font-medium"
                          : "border-input bg-background text-foreground/60"
                      }`}
                    >
                      <option value="">Atribuir...</option>
                      {technicians.map(t => (
                        <option key={t.id} value={t.email}>
                          {t.display_name || t.full_name || t.email}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}