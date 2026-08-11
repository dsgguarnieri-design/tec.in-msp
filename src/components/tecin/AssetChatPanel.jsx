import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { formatDateTime } from "@/utils/formatDate";
import { Send, MessageSquare, Loader2, Check, CheckCheck, Monitor, ChevronDown, ChevronRight, Trash2 } from "lucide-react";

export default function AssetChatPanel({ asset, isAdmin }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const loadMessages = async () => {
      try {
        const list = await base44.entities.AssetChatMessage.filter(
          { asset_id: asset.id },
          "created_date",
          500
        );
        setMessages(list);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadMessages();
    const unsub = base44.entities.AssetChatMessage.subscribe((event) => {
      if (event.type === "create") {
        setMessages((prev) => {
          if (prev.some((m) => m.id === event.data.id)) return prev;
          return [...prev, event.data];
        });
      } else if (event.type === "update") {
        setMessages((prev) => prev.map((m) => (m.id === event.data.id ? event.data : m)));
      } else if (event.type === "delete") {
        setMessages((prev) => prev.filter((m) => m.id !== event.data.id));
      }
    });
    return unsub;
  }, [asset.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    setSending(true);
    try {
      await base44.entities.AssetChatMessage.create({
        asset_id: asset.id,
        content: input.trim(),
        sender_role: "admin",
        author_name: user?.full_name || user?.email || "TEC.IN MSP",
        delivered_to_agent: false,
      });
      setInput("");
    } catch (err) {
      toast({ title: "Erro ao enviar", description: err.message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const pendingCount = messages.filter((m) => m.sender_role === "admin" && !m.delivered_to_agent).length;
  const lastMessage = messages[messages.length - 1];

  const handleClearPending = async () => {
    try {
      const pending = messages.filter((m) => m.sender_role === "admin" && !m.delivered_to_agent);
      if (pending.length === 0) return;
      await base44.entities.AssetChatMessage.bulkUpdate(
        pending.map((m) => ({ id: m.id, delivered_to_agent: true }))
      );
      toast({ title: "Mensagens limpas", description: `${pending.length} mensagem(s) marcada(s) como entregue.` });
    } catch (err) {
      toast({ title: "Erro ao limpar", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div>
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center justify-between w-full mb-2"
      >
        <h4 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5" />
          Chat com a Máquina
          {pendingCount > 0 && (
            <>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">
                {pendingCount} pendente{pendingCount > 1 ? "s" : ""}
              </span>
              {isAdmin && (
                <button
                  onClick={handleClearPending}
                  className="text-[10px] text-foreground/40 hover:text-primary flex items-center gap-0.5 ml-1"
                  title="Marcar todas as pendentes como entregue"
                >
                  <Trash2 className="w-3 h-3" /> limpar
                </button>
              )}
            </>
          )}
        </h4>
        {expanded ? <ChevronDown className="w-4 h-4 text-foreground/40" /> : <ChevronRight className="w-4 h-4 text-foreground/40" />}
      </button>
      {!expanded && lastMessage && (
        <div className="rounded-md border border-border px-3 py-1.5 mb-1 text-xs text-foreground/50 truncate">
          <span className="font-medium text-foreground/70">{lastMessage.sender_role === "admin" ? "Você" : lastMessage.author_name || "Máquina"}:</span>{" "}
          {lastMessage.content}
        </div>
      )}
      {expanded && (
        <>
          <div className="rounded-lg border border-border overflow-hidden flex flex-col" style={{ height: "320px" }}>
            {/* Messages area */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-secondary/10">
              {loading ? (
                <div className="flex items-center justify-center h-full">
                  <Loader2 className="w-5 h-5 text-foreground/30 animate-spin" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center gap-2">
                  <Monitor className="w-8 h-8 text-foreground/20" />
                  <p className="text-sm text-foreground/40">
                    Envie uma mensagem e ela aparecerá como popup no canto da tela do computador.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const fromAdmin = msg.sender_role === "admin";
                  return (
                    <div key={msg.id} className={`flex flex-col ${fromAdmin ? "items-end" : "items-start"}`}>
                      <div className={`max-w-[80%] rounded-lg px-3 py-2 ${fromAdmin ? "bg-primary text-white" : "bg-card border border-border text-foreground"}`}>
                        {!fromAdmin && msg.author_name && (
                          <span className="text-[10px] font-semibold text-foreground/50 block mb-0.5">{msg.author_name}</span>
                        )}
                        <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
                      </div>
                      <div className={`flex items-center gap-1 mt-0.5 px-1 ${fromAdmin ? "flex-row-reverse" : ""}`}>
                        {msg.created_date && (
                          <span className="text-[10px] text-foreground/30">{formatDateTime(msg.created_date)}</span>
                        )}
                        {fromAdmin && (
                          msg.delivered_to_agent ? (
                            <span className="flex items-center gap-0.5 text-[10px] text-green-600" title="Entregue na máquina">
                              <CheckCheck className="w-3 h-3" /> Entregue
                            </span>
                          ) : (
                            <span className="flex items-center gap-0.5 text-[10px] text-foreground/30" title="Aguardando entrega">
                              <Check className="w-3 h-3" /> Pendente
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input area */}
            {isAdmin && (
              <form onSubmit={handleSend} className="border-t border-border p-2 bg-card flex items-end gap-2">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend(e);
                    }
                  }}
                  rows={1}
                  placeholder="Digite uma mensagem para a máquina..."
                  className="flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors max-h-24"
                  style={{ minHeight: "38px" }}
                />
                <button
                  type="submit"
                  disabled={!input.trim() || sending}
                  className="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-md bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-40"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </form>
            )}
          </div>
          {isAdmin && (
            <p className="text-[11px] text-foreground/40 mt-1.5">
              As mensagens aparecem como popup no canto da tela em até 30 segundos. O usuário pode responder diretamente pelo popup.
            </p>
          )}
        </>
      )}
    </div>
  );
}