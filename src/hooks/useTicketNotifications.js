import { useEffect, useRef, useState, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toUTCTime } from "@/utils/formatDate";
import { toast } from "@/components/ui/use-toast";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";
const MAX_SEEN_TICKETS = 500;

function getTicketKey(ticket) {
  return String(ticket?.id || ticket?.ticket_number || "").trim();
}

function readSeenTickets(storageKey) {
  if (!storageKey || typeof window === "undefined") return [];

  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
    return Array.isArray(stored) ? stored.filter(Boolean).map(String) : [];
  } catch {
    return [];
  }
}

export function useTicketNotifications() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const mountedAtRef = useRef(Date.now());
  const seenTicketIdsRef = useRef(new Set());
  const [pushEnabled, setPushEnabled] = useState(false);
  const storageKey = user?.email
    ? `sentix:ticket-notifications:seen:${user.email.trim().toLowerCase()}`
    : null;

  useEffect(() => {
    seenTicketIdsRef.current = new Set(readSeenTickets(storageKey));
  }, [storageKey]);

  const rememberTicket = useCallback((ticket) => {
    const ticketKey = getTicketKey(ticket);
    if (!ticketKey) return false;

    // Releia o armazenamento para deduplicar tambem quando os layouts desktop
    // e mobile estiverem montados ao mesmo tempo durante uma troca responsiva.
    const persistedIds = readSeenTickets(storageKey);
    const seenIds = new Set([...persistedIds, ...seenTicketIdsRef.current]);
    if (seenIds.has(ticketKey)) {
      seenTicketIdsRef.current = seenIds;
      return false;
    }

    seenIds.add(ticketKey);
    const boundedIds = Array.from(seenIds).slice(-MAX_SEEN_TICKETS);
    seenTicketIdsRef.current = new Set(boundedIds);

    if (storageKey && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(boundedIds));
      } catch {
        // A notificacao continua deduplicada em memoria se o armazenamento
        // estiver indisponivel ou bloqueado pelo navegador.
      }
    }

    return true;
  }, [storageKey]);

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
      toast({ title: "Push não suportado", description: "Seu navegador não suporta notificações.", variant: "destructive" });
      return false;
    }
    if (Notification.permission === "granted") {
      setPushEnabled(true);
      toast({ title: "Push já ativo", description: "Notificações push estão ativadas." });
      return true;
    }
    if (Notification.permission === "denied") {
      setPushEnabled(false);
      toast({ title: "Push bloqueado", description: "Habilite nas configurações do navegador.", variant: "destructive" });
      return false;
    }
    const result = await Notification.requestPermission();
    const granted = result === "granted";
    setPushEnabled(granted);
    toast({
      title: granted ? "Push ativado" : "Push negado",
      description: granted ? "Você receberá notificações push." : "Permissão negada pelo navegador.",
      variant: granted ? "default" : "destructive",
    });
    return granted;
  }, []);

  const notifyNewTicket = useCallback((ticket) => {
    if (!ticket) return;

    const title = ticket.subject || "Sem assunto";
    const ticketNumber = ticket.ticket_number || "";
    const priority = ticket.priority || "Média";
    const body = `${ticketNumber ? ticketNumber + " — " : ""}${title}\nPrioridade: ${priority}`;

    // 1. Toast notification (always visible on-screen)
    toast({
      title: "🔔 Novo chamado recebido",
      description: body,
    });

    // 2. Web Push notification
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
  }, []);

  // Real-time subscription for new tickets
  useEffect(() => {
    if (!isAdmin) return;

    const unsubscribe = base44.entities.SupportTicket.subscribe((event) => {
      if (event.type !== "create") return;
      const ticket = event.data;
      if (!ticket) return;

      const ticketTime = toUTCTime(ticket.created_date);
      if (!ticketTime) return;
      if (ticketTime < mountedAtRef.current - 30000) return;
      if (!rememberTicket(ticket)) return;

      notifyNewTicket(ticket);
    });

    return unsubscribe;
  }, [isAdmin, notifyNewTicket, rememberTicket]);

  // Polling fallback — check for new tickets every 15s
  useEffect(() => {
    if (!isAdmin) return;

    const poll = async () => {
      if (document.hidden || !navigator.onLine) return;
      try {
        const recent = await base44.entities.SupportTicket.list("-created_date", 5);
        if (!recent || recent.length === 0) return;

        for (const ticket of recent) {
          const ticketTime = toUTCTime(ticket.created_date);
          if (!ticketTime) continue;
          if (ticketTime > mountedAtRef.current - 30000 && rememberTicket(ticket)) {
            notifyNewTicket(ticket);
          }
        }
      } catch (err) {
        // Silent
      }
    };

    const initialTimeout = setTimeout(poll, 5000);
    const interval = setInterval(poll, 60000);
    return () => { clearTimeout(initialTimeout); clearInterval(interval); };
  }, [isAdmin, notifyNewTicket, rememberTicket]);

  return {
    pushEnabled,
    enablePush,
  };
}
