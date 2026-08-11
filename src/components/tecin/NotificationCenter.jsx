import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Bell, BellRing, CalendarClock, CheckCheck, AlertTriangle, MessageSquare, RefreshCw, Activity, ShieldAlert, UserPlus } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDateTime } from "@/utils/formatDate";
import { filterVisibleTickets } from "@/utils/ticketAccess";
import { useDemoFilter, useIsDemoMode } from "@/contexts/DemoModeContext";

const STATUS_LABELS = {
  open: "Aberto",
  in_progress: "Em atendimento",
  service_completed: "Atendimento concluído",
  reopened: "Reaberto",
  resolved: "Resolvido",
  closed: "Fechado",
};

export default function NotificationCenter() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const navigate = useNavigate();
  const location = useLocation();
  const [notifications, setNotifications] = useState([]);
  const [readIds, setReadIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const storageKey = `sentix_notifications_read_${user?.email || "anonymous"}`;
  const demoFilter = useDemoFilter();
  const isDemoMode = useIsDemoMode();

  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
      setReadIds(new Set(Array.isArray(stored) ? stored : []));
    } catch {
      setReadIds(new Set());
    }
  }, [storageKey]);

  const loadNotifications = useCallback(async () => {
    if (!user?.email) return;
    try {
      const [tickets, history, messages, clients, patchPolicies, patchTasks, registeredUsers, monitoringAlerts, agendaCards] = await Promise.all([
        base44.entities.SupportTicket.filter(demoFilter, "-updated_date", 100).catch(() => []),
        base44.entities.TicketHistory.list("-created_date", 100).catch(() => []),
        base44.entities.TicketMessage.list("-created_date", 100).catch(() => []),
        base44.entities.Client.filter(demoFilter, "-updated_date", 500).catch(() => []),
        isAdmin && !isDemoMode ? base44.entities.PatchPolicy.list("-updated_date", 100).catch(() => []) : Promise.resolve([]),
        isAdmin && !isDemoMode ? base44.entities.AssetTask.list("-created_date", 200).catch(() => []) : Promise.resolve([]),
        isAdmin && !isDemoMode ? base44.entities.User.list("-created_date", 50).catch(() => []) : Promise.resolve([]),
        isAdmin ? base44.entities.MonitoringAlert.list("-updated_date", 100).catch(() => []) : Promise.resolve([]),
        isAdmin ? base44.entities.AgendaCard.list("due_at", 200).catch(() => []) : Promise.resolve([]),
      ]);
      const allowedClientIds = new Set(clients.map((client) => client.id));
      const visibleTickets = filterVisibleTickets(tickets, user, allowedClientIds);
      const ticketById = new Map(visibleTickets.map((ticket) => [ticket.id, ticket]));
      const currentEmail = user.email.toLowerCase();
      const items = [];

      for (const entry of history) {
        if ((entry.user_email || "").toLowerCase() === currentEmail) continue;
        const ticket = ticketById.get(entry.ticket_id);
        if (!ticket) continue;
        const isClosureReminder = entry.action === "closure_reminder";
        if (isClosureReminder && (entry.requester_email || "").toLowerCase() !== currentEmail) continue;
        if (ticket.notification_admin_only && !isAdmin) continue;
        if (ticket.source === "agent_alert") continue;
        const isCreated = entry.action === "created";
        items.push({
          id: `history:${entry.id}`,
          type: isClosureReminder ? "reminder" : isCreated ? "ticket" : "change",
          title: isClosureReminder
            ? `Fechamento pendente ${entry.ticket_number || ticket?.ticket_number || ""}`
            : isCreated ? "Novo chamado recebido" : `Alteração no chamado ${entry.ticket_number || ticket?.ticket_number || ""}`,
          description: entry.description,
          date: entry.created_date,
          clientId: ticket?.client_id,
          ticketId: ticket?.id,
        });
      }

      for (const message of messages) {
        if ((message.author_email || "").toLowerCase() === currentEmail || message.is_internal) continue;
        const ticket = ticketById.get(message.ticket_id);
        if (!ticket) continue;
        if (ticket.notification_admin_only && !isAdmin) continue;
        items.push({
          id: `message:${message.id}`,
          type: "message",
          title: `Nova mensagem ${ticket?.ticket_number ? `no ${ticket.ticket_number}` : "em chamado"}`,
          description: message.content || "Você recebeu uma nova mensagem.",
          date: message.created_date,
          clientId: ticket?.client_id,
          ticketId: ticket?.id,
        });
      }

      for (const ticket of visibleTickets) {
        if (ticket.notification_admin_only && !isAdmin) continue;
        if (ticket.source === "agent_alert") continue;
        if (ticket.priority !== "Crítica" || ["resolved", "closed"].includes(ticket.status)) continue;
        items.push({
          id: `alert:${ticket.id}:${ticket.status}`,
          type: "alert",
          title: `Alerta crítico ${ticket.ticket_number || ""}`,
          description: `${ticket.subject || "Chamado crítico"} · ${STATUS_LABELS[ticket.status] || ticket.status}`,
          date: ticket.updated_date || ticket.created_date,
          clientId: ticket.client_id,
          ticketId: ticket.id,
        });
      }

      if (isAdmin) {
        const agendaNow = Date.now();
        const agendaWindow = agendaNow + (24 * 60 * 60 * 1000);
        for (const card of agendaCards) {
          if (card.status === "completed" || card.status === "archived") continue;
          if (isDemoMode ? !allowedClientIds.has(card.client_id) : card.client_id && !allowedClientIds.has(card.client_id)) continue;
          const dueAt = new Date(card.due_at || card.end_at || 0).getTime();
          if (!dueAt || dueAt > agendaWindow) continue;
          const overdue = dueAt < agendaNow;
          items.push({
            id: `agenda-card:${card.id}:${card.due_at || card.end_at}`,
            type: "agenda",
            title: overdue ? "Atividade atrasada" : "Atividade nas próximas 24 horas",
            description: `${card.title}${overdue ? " · prazo vencido" : " · prazo próximo"}`,
            date: card.due_at || card.end_at,
            route: "agenda",
            cardId: card.id,
          });
        }

        for (const alert of monitoringAlerts) {
          if (alert.status !== "triggered") continue;
          if (isDemoMode ? !allowedClientIds.has(alert.client_id) : alert.client_id && !allowedClientIds.has(alert.client_id)) continue;
          items.push({
            id: `monitoring-alert:${alert.id}:${alert.triggered_at || alert.updated_date}`,
            type: "monitor",
            title: alert.ticket_number
              ? `Chamado automático ${alert.ticket_number}`
              : "Alerta automático do agente",
            description: `${alert.summary || alert.rule_name || "Monitoramento"} · ${alert.details || "Requer atenção"}`,
            date: alert.triggered_at || alert.updated_date,
            route: "monitoring",
          });
        }

        const registrationCutoff = Date.now() - (7 * 24 * 60 * 60 * 1000);
        for (const registeredUser of registeredUsers) {
          const registeredAt = registeredUser.created_date || registeredUser.created_at;
          const registeredTimestamp = new Date(registeredAt || 0).getTime();
          if (!registeredTimestamp || registeredTimestamp < registrationCutoff) continue;
          if ((registeredUser.email || "").toLowerCase() === currentEmail) continue;
          const roleLabel = registeredUser.role === "admin"
            ? "Administrador"
            : registeredUser.role === "gestor" ? "Gestor"
            : registeredUser.role === "tecnico" ? "Técnico" : "Usuário";
          const displayName = registeredUser.display_name || registeredUser.full_name || registeredUser.email || "Novo usuário";
          items.push({
            id: `user-registration:${registeredUser.id}`,
            type: "user",
            title: "Novo usuário cadastrado",
            description: `${displayName} · ${registeredUser.email || "E-mail não informado"} · ${roleLabel}`,
            date: registeredAt,
            route: "users",
          });
        }

        const policyById = new Map(patchPolicies.map((policy) => [policy.id, policy]));
        for (const policy of patchPolicies) {
          if (!["failed", "blocked"].includes(policy.last_run_status)) continue;
          items.push({
            id: `patch-policy:${policy.id}:${policy.last_run_key}:${policy.last_run_status}`,
            type: "patch",
            title: `Política de patches requer atenção`,
            description: `${policy.name} · ${policy.last_error || "Implantação interrompida"}`,
            date: policy.updated_date || policy.last_run_at,
            route: "assets",
          });
        }
        const assetsWithCompletedPatch = new Set();
        for (const task of patchTasks) {
          if (!task.patch_policy_id || task.status !== "completed") continue;
          const assetKey = task.asset_id || task.hostname;
          if (!assetKey || assetsWithCompletedPatch.has(assetKey)) continue;
          assetsWithCompletedPatch.add(assetKey);
          if (!task.result?.reboot_required) continue;
          const policy = policyById.get(task.patch_policy_id);
          items.push({
            id: `patch-reboot:${task.id}`,
            type: "patch",
            title: "Reinicialização pendente após patches",
            description: `${task.hostname || "Ativo"} · ${policy?.name || "Política de atualização"}`,
            date: task.executed_at || task.created_date,
            route: "assets",
          });
        }
      }

      items.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
      setNotifications(items.slice(0, 40));
    } finally {
      setLoading(false);
    }
  }, [user?.email, user?.id, user?.role, isAdmin, JSON.stringify(demoFilter), isDemoMode]);

  useEffect(() => {
    if (!isAdmin) return;
    const repairKey = "sentix_ticket_access_repair_v1";
    if (window.localStorage.getItem(repairKey) === "done") return;

    base44.functions.invoke("repairTicketAccess", {})
      .then((response) => {
        if (response.data?.success) {
          window.localStorage.setItem(repairKey, "done");
          loadNotifications();
        }
      })
      .catch(() => {
        // A próxima abertura tentará novamente caso a função ainda não esteja publicada.
      });
  }, [isAdmin, loadNotifications]);

  const reloadTimer = useRef(null);
  const debouncedReload = useCallback(() => {
    if (reloadTimer.current) window.clearTimeout(reloadTimer.current);
    reloadTimer.current = window.setTimeout(() => {
      reloadTimer.current = null;
      loadNotifications();
    }, 600);
  }, [loadNotifications]);

  useEffect(() => {
    loadNotifications();
    const intervalId = window.setInterval(loadNotifications, 60000);
    const unsubscribers = [
      base44.entities.SupportTicket.subscribe(debouncedReload),
      base44.entities.TicketHistory.subscribe(debouncedReload),
      base44.entities.TicketMessage.subscribe(debouncedReload),
    ];
    if (isAdmin) {
      unsubscribers.push(base44.entities.PatchPolicy.subscribe(debouncedReload));
      unsubscribers.push(base44.entities.AssetTask.subscribe(debouncedReload));
      unsubscribers.push(base44.entities.MonitoringAlert.subscribe(debouncedReload));
      unsubscribers.push(base44.entities.AgendaCard.subscribe(debouncedReload));
      try {
        const unsubscribeUsers = base44.entities.User.subscribe(debouncedReload);
        if (unsubscribeUsers) unsubscribers.push(unsubscribeUsers);
      } catch {
        // A lista continua sendo verificada pelo polling de 60 segundos.
      }
    }
    return () => {
      window.clearInterval(intervalId);
      if (reloadTimer.current) window.clearTimeout(reloadTimer.current);
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [loadNotifications, debouncedReload]);

  const saveReadIds = (next) => {
    setReadIds(next);
    window.localStorage.setItem(storageKey, JSON.stringify([...next].slice(-300)));
  };

  const markAsRead = (notification) => {
    const next = new Set(readIds);
    next.add(notification.id);
    saveReadIds(next);
    setOpen(false);
    if (notification.route === "assets") {
      navigate(location.pathname.startsWith("/m") ? "/m/ativos" : "/intranet/ativos");
      return;
    }
    if (notification.route === "monitoring") {
      navigate(location.pathname.startsWith("/m") ? "/m/monitoramento" : "/intranet/monitoramento");
      return;
    }
    if (notification.route === "users") {
      navigate(location.pathname.startsWith("/m") ? "/m/usuarios" : "/intranet/usuarios");
      return;
    }
    if (notification.route === "agenda") {
      if (notification.cardId) {
        window.localStorage.setItem("sentix-agenda-open-card", notification.cardId);
      }
      navigate(location.pathname.startsWith("/m") ? "/m/agenda" : "/intranet/agenda");
      return;
    }
    if (notification.clientId) {
      if (notification.ticketId) {
        window.localStorage.setItem("sentix-open-ticket", notification.ticketId);
      }
      const basePath = location.pathname.startsWith("/m") ? "/m/clientes" : "/intranet/clientes";
      navigate(`${basePath}/${notification.clientId}`);
    }
  };

  const markAllAsRead = () => {
    const next = new Set(readIds);
    notifications.forEach((notification) => next.add(notification.id));
    saveReadIds(next);
  };

  const unreadCount = useMemo(
    () => notifications.filter((notification) => !readIds.has(notification.id)).length,
    [notifications, readIds]
  );

  const iconFor = (type) => {
    if (type === "alert") return <AlertTriangle className="h-4 w-4 text-destructive" />;
    if (type === "message") return <MessageSquare className="h-4 w-4 text-blue-600" />;
    if (type === "change") return <Activity className="h-4 w-4 text-amber-600" />;
    if (type === "patch") return <ShieldAlert className="h-4 w-4 text-blue-600" />;
    if (type === "user") return <UserPlus className="h-4 w-4 text-blue-600" />;
    if (type === "monitor") return <Activity className="h-4 w-4 text-blue-600" />;
    if (type === "reminder") return <BellRing className="h-4 w-4 text-blue-600" />;
    if (type === "agenda") return <CalendarClock className="h-4 w-4 text-blue-600" />;
    return <BellRing className="h-4 w-4 text-primary" />;
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground/70 transition-colors hover:bg-secondary hover:text-primary"
          aria-label={`Notificações${unreadCount ? `: ${unreadCount} não lidas` : ""}`}
          title="Notificações"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[9px] font-bold text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[380px] max-w-[calc(100vw-1.5rem)] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <div className="text-sm font-bold text-foreground">Notificações</div>
            <div className="text-xs text-foreground/50">{unreadCount} não lida(s)</div>
          </div>
          {unreadCount > 0 && (
            <button type="button" onClick={markAllAsRead} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              <CheckCheck className="h-3.5 w-3.5" />
              Marcar todas como lidas
            </button>
          )}
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-foreground/50">
              <RefreshCw className="h-4 w-4 animate-spin" /> Carregando...
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-10 text-center text-sm text-foreground/50">Nenhuma notificação.</div>
          ) : notifications.map((notification) => {
            const unread = !readIds.has(notification.id);
            return (
              <button
                type="button"
                key={notification.id}
                onClick={() => markAsRead(notification)}
                className={`flex w-full gap-3 border-b border-border/60 px-4 py-3 text-left transition-colors hover:bg-secondary/50 ${unread ? "bg-primary/5" : ""}`}
              >
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                  {iconFor(notification.type)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <span className={`flex-1 truncate text-sm ${unread ? "font-bold text-foreground" : "font-medium text-foreground/70"}`}>
                      {notification.title}
                    </span>
                    {unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-foreground/55">{notification.description}</p>
                  <div className="mt-1 text-[10px] text-foreground/40">{formatDateTime(notification.date)}</div>
                </div>
              </button>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}