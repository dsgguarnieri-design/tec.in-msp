import { useEffect, useRef, useState, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toUTCTime } from "@/utils/formatDate";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

export function useTicketNotifications() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const mountedAtRef = useRef(Date.now());
  const notifConvRef = useRef(null);
  const lastTicketIdRef = useRef(null);
  const [whatsappConnected, setWhatsappConnected] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);

  const checkPushPermission = useCallback(() => {
    if (!("Notification" in window)) return false;
    return Notification.permission === "granted";
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    setPushEnabled(checkPushPermission());
  }, [isAdmin, checkPushPermission]);

  const enablePush = useCallback(async () => {
    if (!("Notification" in window)) {
      alert("Seu navegador não suporta notificações push.");
      return false;
    }
    if (Notification.permission === "granted") {
      setPushEnabled(true);
      return true;
    }
    if (Notification.permission === "denied") {
      alert("As notificações foram bloqueadas no seu navegador. Habilite nas configurações do site.");
      return false;
    }
    const result = await Notification.requestPermission();
    const granted = result === "granted";
    setPushEnabled(granted);
    if (!granted) {
      alert("Permissão de notificação negada. Você não receberá alertas push.");
    }
    return granted;
  }, []);

  // Find admin's notification agent conversation (WhatsApp)
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    const findConv = async () => {
      try {
        const convs = await base44.agents.listConversations({ agent_name: "notification_agent" });
        if (!cancelled && convs && convs.length > 0) {
          notifConvRef.current = convs[0];
          setWhatsappConnected(true);
        } else {
          notifConvRef.current = null;
          setWhatsappConnected(false);
        }
      } catch (err) {
        notifConvRef.current = null;
        setWhatsappConnected(false);
      }
    };
    findConv();
    const interval = setInterval(findConv, 60000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [isAdmin]);

  const notifyNewTicket = useCallback((ticket) => {
    if (!ticket) return;

    const title = ticket.subject || "Sem assunto";
    const ticketNumber = ticket.ticket_number || "";
    const priority = ticket.priority || "Média";
    const body = `${ticketNumber ? ticketNumber + " — " : ""}${title}\nPrioridade: ${priority}`;

    // 1. Web Push notification
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        const n = new Notification("Novo chamado recebido", {
          body,
          icon: LOGO_URL,
          tag: ticket.id,
        });
        n.onclick = () => { window.focus(); n.close(); };
      } catch (err) {
        console.error("[TEC.IN] Push notification error:", err);
      }
    }

    // 2. WhatsApp notification via notification agent
    if (notifConvRef.current) {
      const msg = `Novo chamado: ${ticketNumber || "sem numero"} — ${title}. Prioridade: ${priority}.`;
      base44.agents
        .addMessage(notifConvRef.current, { role: "user", content: msg })
        .catch((e) => console.error("[TEC.IN] WhatsApp notification error:", e));
    }
  }, []);

  // Real-time subscription for new tickets
  useEffect(() => {
    if (!isAdmin) return;

    const unsubscribe = base44.entities.SupportTicket.subscribe((event) => {
      if (event.type !== "create") return;
      const ticket = event.data;
      if (!ticket) return;

      if (lastTicketIdRef.current === ticket.id) return;
      lastTicketIdRef.current = ticket.id;

      // Use toUTCTime to force UTC parsing (Base44 dates lack 'Z' suffix)
      const ticketTime = toUTCTime(ticket.created_date);
      if (!ticketTime) return;
      if (ticketTime < mountedAtRef.current - 30000) return;

      notifyNewTicket(ticket);
    });

    return unsubscribe;
  }, [isAdmin, notifyNewTicket]);

  // Polling fallback — check for new tickets every 15s
  useEffect(() => {
    if (!isAdmin) return;

    const poll = async () => {
      try {
        const recent = await base44.entities.SupportTicket.list("-created_date", 5);
        if (!recent || recent.length === 0) return;

        // Find any ticket created after mount that we haven't notified yet
        for (const ticket of recent) {
          const ticketTime = toUTCTime(ticket.created_date);
          if (!ticketTime) continue;
          if (ticketTime > mountedAtRef.current - 30000 && lastTicketIdRef.current !== ticket.id) {
            lastTicketIdRef.current = ticket.id;
            notifyNewTicket(ticket);
            break; // only notify one at a time per poll cycle
          }
        }
      } catch (err) {
        // Silent
      }
    };

    const initialTimeout = setTimeout(poll, 5000);
    const interval = setInterval(poll, 15000);
    return () => { clearTimeout(initialTimeout); clearInterval(interval); };
  }, [isAdmin, notifyNewTicket]);

  return {
    pushEnabled,
    enablePush,
    whatsappConnected,
    whatsappConnectUrl: base44.agents.getWhatsAppConnectURL("notification_agent"),
  };
}