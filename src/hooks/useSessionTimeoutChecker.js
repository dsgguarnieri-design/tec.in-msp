import { useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";

const AGENT_NAME = "support_agent";
const TIMEOUT_MINUTES = 10;
const CHECK_INTERVAL_MS = 3 * 60 * 1000; // 3 minutos
const WHATSAPP_WINDOW_MS = 23 * 60 * 60 * 1000; // 23h (janela WhatsApp de 24h)

/**
 * Verifica conversas do agente de suporte WhatsApp que estão inativas
 * há mais de 10 minutos e dispara o timeout automaticamente.
 *
 * Funciona apenas enquanto um admin está com o painel intranet aberto,
 * pois o service role não consegue acessar conversas do WhatsApp.
 */
export function useSessionTimeoutChecker(enabled) {
  const timedOutRef = useRef(new Set());

  useEffect(() => {
    if (!enabled) return;

    let active = true;

    const checkTimeouts = async () => {
      if (!active) return;
      try {
        const conversations = await base44.agents.listConversations({ agent_name: AGENT_NAME });
        if (!active || !conversations || conversations.length === 0) return;

        const now = Date.now();
        const timeoutMs = TIMEOUT_MINUTES * 60 * 1000;

        for (const conv of conversations) {
          if (timedOutRef.current.has(conv.id)) continue;

          const messages = conv.messages || [];
          if (messages.length === 0) continue;

          const lastMsg = messages[messages.length - 1];
          const lastMsgTime = new Date(lastMsg.created_date || conv.updated_date || conv.created_date).getTime();

          if (isNaN(lastMsgTime)) continue;

          const elapsed = now - lastMsgTime;

          // Pular se ainda não passou 10 min
          if (elapsed < timeoutMs) continue;

          // Pular se já passou da janela de 24h do WhatsApp
          if (elapsed > WHATSAPP_WINDOW_MS) continue;

          // Pular se a última mensagem já é o timeout
          if (lastMsg.content && lastMsg.content.includes("atendimento foi encerrado automaticamente")) {
            timedOutRef.current.add(conv.id);
            continue;
          }

          // Pular se a última mensagem é o encerramento normal (opção 5)
          if (lastMsg.content && lastMsg.content.includes("Tenha um ótimo dia")) {
            timedOutRef.current.add(conv.id);
            continue;
          }

          // Disparar o timeout
          try {
            await base44.agents.addMessage(conv, { role: "user", content: "SYSTEM_TIMEOUT_TRIGGER" });
            timedOutRef.current.add(conv.id);
            console.log(`[SessionTimeout] Timeout disparado para conversa ${conv.id}`);
          } catch (err) {
            console.error(`[SessionTimeout] Erro ao disparar timeout para ${conv.id}:`, err);
          }
        }
      } catch (err) {
        console.error("[SessionTimeout] Erro ao verificar conversas:", err);
      }
    };

    // Executar imediatamente e depois a cada intervalo
    checkTimeouts();
    const interval = setInterval(checkTimeouts, CHECK_INTERVAL_MS);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [enabled]);
}