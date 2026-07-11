import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

export function useTicketNotifications() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const mountedAtRef = useRef(Date.now());
  const notifConvRef = useRef(null);
  const [whatsappConnected, setWhatsappConnected] = useState(false);

  // Request browser notification permission for admins
  useEffect(() => {
    if (!isAdmin) return;
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, [isAdmin]);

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
        // WhatsApp not connected yet — silent
      }
    };
    findConv();
    // Re-check periodically in case admin connects WhatsApp during session
    const interval = setInterval(findConv, 60000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [isAdmin]);

  // Subscribe to new ticket creation events
  useEffect(() => {
    if (!isAdmin) return;

    const unsubscribe = base44.entities.SupportTicket.subscribe((event) => {
      if (event.type !== "create") return;
      const ticket = event.data;
      if (!ticket) return;

      // Only notify for tickets created after mount (10s buffer for clock drift)
      const ticketTime = new Date(ticket.created_date).getTime();
      if (ticketTime < mountedAtRef.current - 10000) return;

      const title = ticket.subject || "Sem assunto";
      const ticketNumber = ticket.ticket_number || "";
      const priority = ticket.priority || "Média";
      const body = `${ticketNumber ? ticketNumber + " — " : ""}${title}\nPrioridade: ${priority}`;

      // 1. Web Push notification (browser)
      if ("Notification" in window && Notification.permission === "granted") {
        try {
          const n = new Notification("Novo chamado recebido", {
            body,
            icon: LOGO_URL,
            tag: ticket.id,
          });
          n.onclick = () => { window.focus(); n.close(); };
        } catch (err) {
          // Silent
        }
      }

      // 2. WhatsApp notification via notification agent
      if (notifConvRef.current) {
        const msg = `Novo chamado: ${ticketNumber || "sem numero"} — ${title}. Prioridade: ${priority}.`;
        base44.agents
          .addMessage(notifConvRef.current, { role: "user", content: msg })
          .catch(() => {});
      }
    });

    return unsubscribe;
  }, [isAdmin]);

  return {
    whatsappConnected,
    whatsappConnectUrl: base44.agents.getWhatsAppConnectURL("notification_agent"),
  };
}