import React, { useState, useEffect, useRef, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Send, Loader2, Bot, ArrowLeft, MessageCircle, RefreshCw, AlertCircle, MessageSquare, Phone } from "lucide-react";
import AgentMessageBubble from "@/components/tecin/AgentMessageBubble";

const AGENT_NAME = "support_agent";

export default function MobileAgentChat() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [listError, setListError] = useState(null);
  const messagesEndRef = useRef(null);

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const allConvs = await base44.agents.listConversations({ agent_name: AGENT_NAME });
      const light = (allConvs || []).map((c) => {
        const msgs = c.messages || [];
        const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
        const waFrom = msgs.find((m) => m.additional_message_params?.whatsapp_from)?.additional_message_params?.whatsapp_from;
        return {
          id: c.id,
          created_date: c.created_date,
          updated_date: c.updated_date,
          agent_name: c.agent_name,
          title: c.title,
          whatsapp_from: waFrom || null,
          message_count: msgs.length,
          preview: lastMsg?.content?.slice(0, 100) || "",
          preview_role: lastMsg?.role || "",
        };
      });
      light.sort((a, b) => new Date(b.updated_date || 0).getTime() - new Date(a.updated_date || 0).getTime());
      setConversations(light);
    } catch (err) {
      console.error("Erro ao carregar conversas:", err);
      setListError(err?.message || "Erro ao carregar");
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    loadConversations();
    const onFocus = () => loadConversations();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [isAdmin, loadConversations]);

  useEffect(() => {
    if (!selectedId) return;
    setLoadingMessages(true);
    setMessages([]);
    base44.agents.getConversation(selectedId).then((conv) => {
      setMessages(conv?.messages || []);
      setLoadingMessages(false);
    }).catch(() => setLoadingMessages(false));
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
    if (!input.trim() || sending || !selectedId) return;
    const content = input.trim();
    setInput("");
    setSending(true);
    try {
      const conv = await base44.agents.getConversation(selectedId);
      await base44.agents.addMessage(conv, { role: "user", content });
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
        <p className="text-sm text-foreground/50">Acesso restrito.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-border overflow-hidden" style={{ height: "calc(100vh - 160px)" }}>
      <div className="flex h-full">
        {/* Conversation list */}
        <div className={`border-r border-border flex flex-col ${selectedId ? "hidden flex-none" : "flex flex-1"}`}>
          <div className="px-3 py-2 border-b border-border flex items-center justify-between">
            <span className="text-sm font-semibold">Conversas</span>
            <button onClick={loadConversations} disabled={loadingList} className="p-1 active:bg-secondary">
              <RefreshCw className={`w-3.5 h-3.5 text-foreground/50 ${loadingList ? "animate-spin" : ""}`} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loadingList ? (
              <div className="flex items-center justify-center py-10"><Loader2 className="w-5 h-5 text-foreground/30 animate-spin" /></div>
            ) : listError ? (
              <div className="text-center py-10 px-4">
                <AlertCircle className="w-8 h-8 text-destructive/40 mx-auto mb-2" />
                <p className="text-sm text-destructive/70 mb-2">{listError}</p>
                <button onClick={loadConversations} className="text-xs text-primary">Tentar novamente</button>
              </div>
            ) : conversations.length === 0 ? (
              <div className="text-center py-10">
                <MessageSquare className="w-8 h-8 text-foreground/20 mx-auto mb-2" />
                <p className="text-sm text-foreground/50">Nenhuma conversa.</p>
              </div>
            ) : (
              conversations.map(conv => (
                <button key={conv.id} onClick={() => setSelectedId(conv.id)} className={`w-full text-left px-3 py-2.5 border-b border-border active:bg-secondary/30 ${selectedId === conv.id ? "bg-secondary/50" : ""}`}>
                  <div className="flex items-center gap-2">
                    {conv.whatsapp_from && <Phone className="w-3 h-3 text-green-600 shrink-0" />}
                    <span className="text-sm font-medium text-foreground truncate flex-1">{conv.title || conv.whatsapp_from || "Sem título"}</span>
                  </div>
                  {conv.whatsapp_from && <div className="text-xs text-foreground/50 truncate mt-0.5">WhatsApp: {conv.whatsapp_from}</div>}
                  {conv.preview && <div className="text-xs text-foreground/40 truncate mt-0.5">{conv.preview}</div>}
                  <div className="text-[10px] text-foreground/40 mt-0.5">{conv.updated_date ? new Date(conv.updated_date).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : ""}</div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Chat area */}
        <div className={`flex-1 flex flex-col ${selectedId ? "flex" : "hidden"}`}>
          {selectedId ? (
            <>
              <div className="px-3 py-2 border-b border-border flex items-center gap-2">
                <button onClick={() => setSelectedId(null)} className="p-1 active:bg-secondary">
                  <ArrowLeft className="w-5 h-5 text-foreground/50" />
                </button>
                <Bot className="w-4 h-4 text-primary" />
                <span className="text-sm font-semibold text-foreground truncate flex-1">
                  {conversations.find(c => c.id === selectedId)?.title || "Conversa"}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-secondary/10">
                {loadingMessages ? (
                  <div className="flex items-center justify-center py-10"><Loader2 className="w-5 h-5 text-foreground/30 animate-spin" /></div>
                ) : messages.length === 0 ? (
                  <div className="text-center py-10 text-sm text-foreground/50">Nenhuma mensagem.</div>
                ) : (
                  messages.map((msg, idx) => <AgentMessageBubble key={idx} message={msg} />)
                )}
                <div ref={messagesEndRef} />
              </div>
              <form onSubmit={handleSend} className="p-2 border-t border-border flex items-center gap-2">
                <input type="text" value={input} onChange={e => setInput(e.target.value)} placeholder="Mensagem..." className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                <button type="submit" disabled={!input.trim() || sending} className="w-9 h-9 rounded-md bg-primary text-white flex items-center justify-center disabled:opacity-50">
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
              <Bot className="w-12 h-12 text-foreground/20 mb-3" />
              <p className="text-sm text-foreground/50">Selecione uma conversa.</p>
              <a href={base44.agents.getWhatsAppConnectURL(AGENT_NAME)} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-green-500 text-green-700 text-sm font-semibold">
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}