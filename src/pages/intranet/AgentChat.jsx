import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { MessageSquare, Send, Loader2, Bot, ArrowLeft, MessageCircle, RefreshCw, AlertCircle } from "lucide-react";
import AgentMessageBubble from "@/components/tecin/AgentMessageBubble";

const AGENT_NAME = "support_agent";

export default function AgentChat() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "gestor";
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [listError, setListError] = useState(null);
  const messagesEndRef = useRef(null);

  const loadConversations = async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const res = await base44.functions.invoke("listAgentConversations", { agent_name: AGENT_NAME });
      setConversations(res.data?.conversations || []);
    } catch (err) {
      console.error(err);
      setListError(err?.response?.data?.error || err.message || "Erro ao carregar conversas");
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadConversations();
    // Auto-refresh when the tab regains focus
    const onFocus = () => loadConversations();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setLoadingMessages(true);
    setMessages([]);
    base44.functions.invoke("getAgentConversation", { conversationId: selectedId }).then((res) => {
      setMessages(res.data?.conversation?.messages || []);
      setLoadingMessages(false);
    }).catch((err) => {
      console.error(err);
      setLoadingMessages(false);
    });

    const unsubscribe = base44.agents.subscribeToConversation(selectedId, (data) => {
      setMessages(data?.messages || []);
    });
    return unsubscribe;
  }, [selectedId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!input.trim() || sending) return;
    const content = input.trim();
    setInput("");
    setSending(true);
    try {
      const res = await base44.functions.invoke("getAgentConversation", { conversationId: selectedId });
      await base44.agents.addMessage(res.data.conversation, { role: "user", content });
    } catch (err) {
      console.error(err);
      setInput(content);
    } finally {
      setSending(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="text-center py-12">
        <Bot className="w-10 h-10 text-foreground/20 mx-auto mb-3" />
        <p className="text-sm text-foreground/50">Acesso restrito a administradores.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// ASSISTENTE</div>
          <h1 className="text-2xl font-heading font-bold text-foreground">Conversas do Assistente</h1>
          <p className="text-sm text-foreground/50 mt-1">Chamados abertos via WhatsApp pelos clientes.</p>
        </div>
        <a
          href={base44.agents.getWhatsAppConnectURL(AGENT_NAME)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-green-500 text-green-700 text-sm font-semibold hover:bg-green-50 transition-colors shrink-0"
        >
          <MessageCircle className="w-4 h-4" />
          WhatsApp
        </a>
      </div>

      <div className="bg-white rounded-xl border border-border overflow-hidden" style={{ height: "70vh" }}>
        <div className="flex h-full">
          {/* Conversation list */}
          <div className={`border-r border-border flex flex-col ${selectedId ? "hidden md:flex w-72" : "flex flex-1"}`}>
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <div className="text-sm font-semibold text-foreground">Conversas</div>
              <button
                onClick={loadConversations}
                disabled={loadingList}
                className="p-1 rounded hover:bg-secondary transition-colors disabled:opacity-50"
                title="Atualizar"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-foreground/50 ${loadingList ? "animate-spin" : ""}`} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {loadingList ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="w-5 h-5 text-foreground/30 animate-spin" />
                </div>
              ) : listError ? (
                <div className="text-center py-10 px-4">
                  <AlertCircle className="w-8 h-8 text-destructive/40 mx-auto mb-2" />
                  <p className="text-sm text-destructive/70 mb-2">{listError}</p>
                  <button onClick={loadConversations} className="text-xs text-primary hover:underline">Tentar novamente</button>
                </div>
              ) : conversations.length === 0 ? (
                <div className="text-center py-10">
                  <MessageSquare className="w-8 h-8 text-foreground/20 mx-auto mb-2" />
                  <p className="text-sm text-foreground/50">Nenhuma conversa ainda.</p>
                </div>
              ) : (
                conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => setSelectedId(conv.id)}
                    className={`w-full text-left px-4 py-3 border-b border-border hover:bg-secondary/30 transition-colors ${selectedId === conv.id ? "bg-secondary/50" : ""}`}
                  >
                    <div className="text-sm font-medium text-foreground truncate">
                      {conv.title || "Sem título"}
                    </div>
                    {conv.whatsapp_from && (
                      <div className="text-xs text-foreground/50 truncate">WhatsApp: {conv.whatsapp_from}</div>
                    )}
                    {conv.preview && (
                      <div className="text-xs text-foreground/40 truncate mt-0.5">
                        {conv.preview_role === "user" ? "" : ""}{conv.preview}
                      </div>
                    )}
                    <div className="text-xs text-foreground/40 mt-0.5">
                      {conv.created_date ? new Date(conv.created_date).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : ""}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Chat area */}
          <div className={`flex-1 flex flex-col ${selectedId ? "flex" : "hidden md:flex"}`}>
            {selectedId ? (
              <>
                <div className="px-4 py-3 border-b border-border flex items-center gap-3">
                  <button
                    onClick={() => setSelectedId(null)}
                    className="md:hidden p-1 rounded hover:bg-secondary transition-colors"
                  >
                    <ArrowLeft className="w-5 h-5 text-foreground/50" />
                  </button>
                  <Bot className="w-5 h-5 text-primary" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-foreground truncate">
                      {conversations.find((c) => c.id === selectedId)?.title || "Conversa"}
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-secondary/10">
                  {loadingMessages ? (
                    <div className="flex items-center justify-center py-10">
                      <Loader2 className="w-5 h-5 text-foreground/30 animate-spin" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="text-center py-10 text-sm text-foreground/50">Nenhuma mensagem.</div>
                  ) : (
                    messages.map((msg, idx) => (
                      <AgentMessageBubble key={idx} message={msg} />
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <form onSubmit={handleSend} className="p-3 border-t border-border flex items-center gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Digite uma mensagem..."
                    className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || sending}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-50"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                <Bot className="w-12 h-12 text-foreground/20 mb-3" />
                <p className="text-sm text-foreground/50">Selecione uma conversa para visualizar.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}