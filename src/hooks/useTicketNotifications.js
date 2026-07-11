import { useEffect, useRef, useState, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

export function useTicketNotifications() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const mountedAtRef = useRef(Date.now());
  const notifConvRef = useRef(null);
  const lastTicketIdRef = useRef(null);
  const [whatsappConnected, setWhatsappConnected] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);

  // Check current push permission status
  const checkPushPermission = useCallback(() => {
    if (!("Notification" in window)) return false;
    return Notification.permission === "granted";
  }, []);

  // Update push status on mount and when admin changes
  useEffect(() => {
    if (!isAdmin) return;
    setPushEnabled(checkPushPermission());
  }, [isAdmin, checkPushPermission]);

  // Request push permission (must be called from user gesture like button click)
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
        }
      } catch (err) {
        // WhatsApp not connected yet
      }
    };
    findConv();
    const interval = setInterval(findConv, 60000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [isAdmin]);

  // Send notifications for a new ticket
  const notifyNewTicket = useCallback((ticket) => {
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

      // Skip if already notified for this ticket
      if (lastTicketIdRef.current === ticket.id) return;
      lastTicketIdRef.current = ticket.id;

      // Only notify for tickets created after mount (10s buffer)
      const ticketTime = new Date(ticket.created_date).getTime();
      if (ticketTime < mountedAtRef.current - 10000) return;

      notifyNewTicket(ticket);
    });

    return unsubscribe;
  }, [isAdmin, notifyNewTicket]);

  // Polling fallback — check for new tickets every 30s
  // (in case real-time subscription doesn't fire for service-role-created records)
  useEffect(() => {
    if (!isAdmin) return;

    const poll = async () => {
      try {
        const recent = await base44.entities.SupportTicket.list("-created_date", 5);
        if (!recent || recent.length === 0) return;

        const newest = recent[0];
        const ticketTime = new Date(newest.created_date).getTime();

        // Only notify if ticket is newer than mount time and hasn't been notified yet
        if (ticketTime > mountedAtRef.current - 10000 && lastTicketIdRef.current !== newest.id) {
          lastTicketIdRef.current = newest.id;
          notifyNewTicket(newest);
        }
      } catch (err) {
        // Silent
      }
    };

    // Start polling after 5s, then every 30s
    const initialTimeout = setTimeout(poll, 5000);
    const interval = setInterval(poll, 30000);
    return () => { clearTimeout(initialTimeout); clearInterval(interval); };
  }, [isAdmin, notifyNewTicket]);

  return {
    pushEnabled,
    enablePush,
    whatsappConnected,
    whatsappConnectUrl: base44.agents.getWhatsAppConnectURL("notification_agent"),
  };
}