import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { History, Loader2, ChevronDown, ChevronUp, Plus, RotateCcw, Star, Wrench, MessageSquarePlus } from "lucide-react";

const ACTION_CONFIG = {
  created: { label: "Criação", icon: Plus, className: "bg-primary/10 text-primary" },
  status_changed: { label: "Status", icon: MessageSquarePlus, className: "bg-blue-100 text-blue-700" },
  service_type_changed: { label: "Atendimento", icon: Wrench, className: "bg-orange-100 text-orange-700" },
  rating_submitted: { label: "Avaliação", icon: Star, className: "bg-yellow-100 text-yellow-700" },
  reopened: { label: "Reabertura", icon: RotateCcw, className: "bg-purple-100 text-purple-700" },
};

function formatDateTime(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleString("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
  });
}

export default function TicketHistoryPanel({ ticket }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  const loadHistory = async () => {
    try {
      const entries = await base44.entities.TicketHistory.filter(
        { ticket_id: ticket.id },
        "-created_date",
        10000
      );
      setHistory(entries);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [ticket.id]);

  useEffect(() => {
    const unsubscribe = base44.entities.TicketHistory.subscribe((event) => {
      if (event.data?.ticket_id === ticket.id) {
        loadHistory();
      }
    });
    return unsubscribe;
  }, [ticket.id]);

  const recent = expanded ? history : history.slice(0, 3);

  return (
    <div className="border-t border-border bg-secondary/10">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-5 py-3 hover:bg-secondary/20 transition-colors"
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground/70">
          <History className="w-4 h-4" />
          Histórico de Mudanças
          {!loading && history.length > 0 && (
            <span className="text-foreground/40">({history.length})</span>
          )}
        </span>
        {expanded ? <ChevronUp className="w-4 h-4 text-foreground/40" /> : <ChevronDown className="w-4 h-4 text-foreground/40" />}
      </button>

      {expanded && (
        <div className="px-5 pb-4 space-y-3 max-h-[200px] overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="w-4 h-4 animate-spin text-foreground/40" />
            </div>
          ) : history.length === 0 ? (
            <p className="text-xs text-foreground/40 text-center py-3">Nenhum histórico registrado.</p>
          ) : (
            <div className="relative pl-5">
              {/* Timeline line */}
              <div className="absolute left-1.5 top-1 bottom-1 w-px bg-border" />

              {recent.map((entry, idx) => {
                const config = ACTION_CONFIG[entry.action] || ACTION_CONFIG.status_changed;
                const Icon = config.icon;
                return (
                  <div key={entry.id || idx} className="relative pb-3 last:pb-0">
                    {/* Timeline dot */}
                    <div className={`absolute -left-[18px] top-0 w-3 h-3 rounded-full border-2 border-white ${config.className}`} />

                    <div className="ml-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${config.className}`}>
                          <Icon className="w-2.5 h-2.5" />
                          {config.label}
                        </span>
                        <span className="text-[10px] text-foreground/50">{formatDateTime(entry.created_date)}</span>
                      </div>
                      <p className="text-xs text-foreground/70 mt-0.5">{entry.description}</p>
                      <p className="text-[10px] text-foreground/40 mt-0.5">
                        por {entry.user_name || entry.user_email || "Sistema"}
                        {entry.user_role && entry.user_role !== "system" && ` · ${entry.user_role}`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}