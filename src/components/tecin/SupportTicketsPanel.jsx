import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { LifeBuoy, MessageCircle, Clock, ChevronRight, Plus, MessageCircle as WhatsAppIcon } from "lucide-react";
import TicketConversation from "@/components/tecin/TicketConversation";

const STATUS_CONFIG = {
  open: { label: "Aberto", className: "bg-primary/10 text-primary" },
  in_progress: { label: "Em Andamento", className: "bg-blue-100 text-blue-700" },
  resolved: { label: "Resolvido", className: "bg-green-100 text-green-700" },
  closed: { label: "Fechado", className: "bg-slate-100 text-slate-500" },
};

const PRIORITY_CONFIG = {
  "Baixa": "bg-slate-100 text-slate-600",
  "Média": "bg-blue-100 text-blue-700",
  "Alta": "bg-orange-100 text-orange-700",
  "Crítica": "bg-red-100 text-red-700",
};

export default function SupportTicketsPanel({ client, refreshTrigger, onOpenNewTicket }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("open");
  const [selectedTicket, setSelectedTicket] = useState(null);

  const loadTickets = async () => {
    try {
      const tix = await base44.entities.SupportTicket.filter(
        { client_id: client.id },
        "-created_date",
        100
      );
      setTickets(tix);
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
    const unsubscribe = base44.entities.SupportTicket.subscribe(() => {
      loadTickets();
    });
    return unsubscribe;
  }, [client.id]);

  const openTickets = tickets.filter((t) => t.status === "open" || t.status === "in_progress");
  const resolvedTickets = tickets.filter((t) => t.status === "resolved" || t.status === "closed");
  const displayed = activeTab === "open" ? openTickets : resolvedTickets;

  return (
    <div className="bg-white rounded-xl border border-border p-6">
      <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// CHAMADOS</div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-heading font-bold text-foreground">Chamados de Suporte</h2>
        <div className="flex items-center gap-2">
          <a
            href={base44.agents.getWhatsAppConnectURL("support_agent")}
            target="_blank"
            rel="noopener noreferrer"
            title="Assistente de abertura de chamado pelo WhatsApp. Salve o contato e sempre que precisar abrir um chamado, basta chamar por aqui — sem precisar entrar no painel do site."
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-green-500 text-green-700 text-sm font-semibold hover:bg-green-50 transition-colors cursor-help"
          >
            <WhatsAppIcon className="w-4 h-4" />
            Agente de IA
          </a>
          <button
            onClick={onOpenNewTicket}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Novo Chamado
          </button>
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setActiveTab("open")}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
            activeTab === "open" ? "bg-primary text-white" : "bg-secondary text-foreground/60 hover:text-primary"
          }`}
        >
          Abertos ({openTickets.length})
        </button>
        <button
          onClick={() => setActiveTab("resolved")}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
            activeTab === "resolved" ? "bg-primary text-white" : "bg-secondary text-foreground/60 hover:text-primary"
          }`}
        >
          Resolvidos ({resolvedTickets.length})
        </button>
      </div>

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
        <div className="space-y-2">
          {displayed.map((ticket) => (
            <button
              key={ticket.id}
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
                  </div>
                  <div className="text-sm font-semibold text-foreground truncate">{ticket.subject}</div>
                  <div className="flex items-center gap-2 text-xs text-foreground/50 mt-0.5">
                    <span>{ticket.category}</span>
                    <span>·</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(ticket.created_date).toLocaleDateString("pt-BR")}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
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