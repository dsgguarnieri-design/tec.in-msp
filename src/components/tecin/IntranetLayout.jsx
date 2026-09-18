import React, { useState, useCallback, useEffect } from "react";
import { Outlet, Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useIdleTimeout } from "@/hooks/useIdleTimeout";
import { isMobileDevice } from "@/utils/isMobile";
import { LogOut, ExternalLink, LayoutDashboard, Share2, Users, Bot, Clock, Bell, Cpu, KeyRound, Settings, ChevronDown, User as UserIcon, Activity, ShieldCheck, Shield, Moon, Sun, Mail, Building2, MessageSquare, CalendarDays, FlaskConical, Boxes, Leaf } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import FeedbackButton from "@/components/tecin/FeedbackButton";
import NotificationCenter from "@/components/tecin/NotificationCenter";
import ChangePasswordModal from "@/components/tecin/ChangePasswordModal";
import UserVaultModal from "@/components/tecin/UserVaultModal";
import { useTicketNotifications } from "@/hooks/useTicketNotifications";
import { useSessionTimeoutChecker } from "@/hooks/useSessionTimeoutChecker";
import { useTheme } from "@/hooks/useTheme";
import sentixLogo from "@/assets/sentixLogo";
import sentixLogoDark from "@/assets/sentixLogoDark";
import { hasPermission } from "@/utils/permissions";
import { useDemoMode, useDemoFilter, useIsDemoMode } from "@/contexts/DemoModeContext";
import DemoBanner from "@/components/tecin/DemoBanner";
import DemoControlPanel from "@/components/tecin/DemoControlPanel";
import TutorialSystem from "@/components/tecin/tutorial/TutorialSystem";

const LOGO_URL = sentixLogo;

function reminderDateLabel(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Horário não informado";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const dayLabel = sameDay ? "Hoje" : date.toDateString() === tomorrow.toDateString() ? "Amanhã" : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return `${dayLabel}, ${date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}

export default function IntranetLayout() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isGestor = user?.role === "gestor" || user?.role === "tecnico";
  const canViewMonitoring = isAdmin || isGestor;
  const can = (k) => hasPermission(user, k);
  const canAssets = can("assets.read");
  const canMonitoring = can("monitoring.read");
  const canBackup = can("backup.read");
  const canVault = can("vault.read");
  const canSecurity = can("security.read");
  const canClients = can("clients.read");
  const canShare = can("clients.write") || can("users.write");
  const canUsers = can("users.read");
  const canAgent = can("agent.use");
  const canDivulgacao = can("divulgacao.read");
  const canAgenda = can("agenda.read");
  const canGerenciar = canClients || canShare || canAgent || canDivulgacao || canUsers;
  const [showWarning, setShowWarning] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [calendarReminders, setCalendarReminders] = useState([]);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { demoMode, toggle: toggleDemo, setDemoPanelOpen, demoPanelOpen } = useDemoMode();
  const demoFilter = useDemoFilter();
  const isDemoMode = useIsDemoMode();

  useEffect(() => {
    if (isMobileDevice()) {
      navigate("/m", { replace: true });
    }
  }, [navigate]);

  const handleLogout = async () => {
    await base44.auth.logout("/login");
  };

  const handleIdleTimeout = useCallback(() => {
    base44.auth.logout("/login");
  }, []);

  const handleIdleWarning = useCallback(() => {
    setShowWarning(true);
  }, []);

  useIdleTimeout(handleIdleTimeout, handleIdleWarning, !isAdmin);

  const dismissWarning = () => setShowWarning(false);

  const { pushEnabled, enablePush } = useTicketNotifications();
  useSessionTimeoutChecker(isAdmin);

  const loadCalendarReminders = useCallback(async () => {
    if (!isAdmin) {
      setCalendarReminders([]);
      return;
    }

    try {
      const start = new Date();
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      const [connectionsResponse, agendaCards, scheduledTicketRows] = await Promise.all([
        base44.functions.invoke("calendarHub", { action: "listConnections" }).catch(() => ({ data: { connections: [] } })),
        base44.entities.AgendaCard.filter(demoFilter, "due_at", 200).catch(() => []),
        base44.entities.SupportTicket.filter(demoFilter, "scheduled_date", 200).catch(() => []),
      ]);
      const inNext24h = (event) => {
        const eventStart = new Date(event.start).getTime();
        return Number.isFinite(eventStart) && eventStart >= start.getTime() && eventStart <= end.getTime();
      };
      const upcomingCards = agendaCards
        .filter(card => !["completed", "archived"].includes(card.status))
        .map(card => ({ id: `card:${card.id}`, subject: card.title, start: card.due_at || card.end_at, source: "sentix", source_name: "Agenda Sentix", source_color: "#ef4b3f" }))
        .filter(inNext24h);
      const upcomingTickets = scheduledTicketRows
        .filter(ticket => ticket.scheduled_date && ["open", "in_progress", "reopened"].includes(ticket.status))
        .map(ticket => ({ id: `ticket:${ticket.id}`, ticket_id: ticket.id, client_id: ticket.client_id, subject: `${ticket.ticket_number ? `${ticket.ticket_number} · ` : ""}${ticket.subject}`, start: ticket.scheduled_date, source: "ticket", source_name: "Chamado agendado", source_color: "#ea580c" }))
        .filter(inNext24h);
      let upcomingEvents = [];
      if (!isDemoMode && (connectionsResponse.data?.connections || []).some(connection => connection.status === "connected" && connection.is_enabled !== false)) {
        const eventsResponse = await base44.functions.invoke("calendarHub", {
          action: "listEvents",
          start: start.toISOString(),
          end: end.toISOString(),
        });
        upcomingEvents = eventsResponse.data?.events || [];
      }
      const unique = new Map();
      [...upcomingCards, ...upcomingTickets, ...upcomingEvents].forEach(event => unique.set(event.id || `${event.subject}:${event.start}:${event.source_name || event.source}`, event));
      setCalendarReminders([...unique.values()].sort((a, b) => new Date(a.start) - new Date(b.start)));
    } catch {
      setCalendarReminders([]);
    }
  }, [isAdmin, JSON.stringify(demoFilter)]);

  useEffect(() => {
    loadCalendarReminders();
    const refreshInterval = window.setInterval(loadCalendarReminders, 10 * 60 * 1000);
    return () => {
      window.clearInterval(refreshInterval);
    };
  }, [isAdmin, loadCalendarReminders]);

  const reminderCount = calendarReminders.length;
  const nextReminder = calendarReminders[0];
  const agendaLabel = reminderCount > 0
    ? `${reminderCount} compromisso${reminderCount > 1 ? "s" : ""} nas próximas 24 horas. Próximo: ${nextReminder.subject || "Compromisso"}, ${new Date(nextReminder.start).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
    : "Agenda sem compromissos nas próximas 24 horas";

  return (
    <div className={`min-h-screen bg-background ${theme === "dark" ? "dark" : ""}`}>
      <DemoBanner />
      <header className="sticky top-0 z-40 bg-background border-b border-border shadow-sm">
        <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-3">
              <img src={theme === "dark" ? sentixLogoDark : LOGO_URL} alt="Sentix AI" className="h-10 sm:h-11 lg:h-12 w-auto object-contain transition-all duration-300" />
            </Link>
          </div>
          <nav className="flex items-center gap-1">
            <Link to="/intranet" data-tour="nav-dashboard" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
              <LayoutDashboard className="w-4 h-4" />
              <span className="hidden md:inline">Painel</span>
            </Link>
            {canAssets && (
              <Link to="/intranet/ativos" data-tour="nav-assets" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <Cpu className="w-4 h-4" />
                <span className="hidden md:inline">Ativos</span>
              </Link>
            )}
            {canMonitoring && (
              <Link to="/intranet/monitoramento" data-tour="nav-monitoring" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <Activity className="w-4 h-4" />
                <span className="hidden md:inline">Monitoramento</span>
              </Link>
            )}
            {canBackup && (
              <Link to="/intranet/backup" data-tour="nav-backup" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden md:inline">Backup</span>
              </Link>
            )}
            {canVault && (isAdmin ? (
              <Link to="/intranet/cofre" data-tour="nav-vault" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <KeyRound className="w-4 h-4" />
                <span className="hidden md:inline">Cofre</span>
              </Link>
            ) : (
              <button onClick={() => setVaultOpen(true)} data-tour="nav-vault" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <KeyRound className="w-4 h-4" />
                <span className="hidden md:inline">Meu Cofre</span>
              </button>
            ))}
            {canSecurity && (
              <Link to="/intranet/seguranca" data-tour="nav-security" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <Shield className="w-4 h-4" />
                <span className="hidden md:inline">Segurança</span>
              </Link>
            )}
            {can("patrimonio.read") && (
              <Link to="/intranet/patrimonio" data-tour="nav-patrimonio" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <Boxes className="w-4 h-4" />
                <span className="hidden md:inline">Patrimônio</span>
              </Link>
            )}
            {canGerenciar && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button data-tour="nav-manage" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                    <Settings className="w-4 h-4" />
                    <span className="hidden md:inline">Gerenciar</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent data-tour="manage-menu-options" align="end" className="w-48">
                  {canClients && (
                    <DropdownMenuItem data-tour="manage-companies" asChild>
                      <Link to="/intranet/empresas" className="cursor-pointer">
                        <Building2 className="w-4 h-4 mr-2" /> Empresas
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {canShare && (
                    <DropdownMenuItem data-tour="manage-sharing" asChild>
                      <Link to="/intranet/compartilhar" className="cursor-pointer">
                        <Share2 className="w-4 h-4 mr-2" /> Compartilhar
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {canAgent && (
                    <DropdownMenuItem data-tour="manage-assistant" asChild>
                      <Link to="/intranet/assistente" className="cursor-pointer">
                        <Bot className="w-4 h-4 mr-2" /> Assistente
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {canDivulgacao && (
                    <DropdownMenuItem data-tour="manage-divulgacao" asChild>
                      <Link to="/intranet/divulgacao" className="cursor-pointer">
                        <Mail className="w-4 h-4 mr-2" /> Divulgação
                      </Link>
                    </DropdownMenuItem>
                  )}
                  {canUsers && (
                    <DropdownMenuItem data-tour="manage-users" asChild>
                      <Link to="/intranet/usuarios" className="cursor-pointer">
                        <Users className="w-4 h-4 mr-2" /> Usuários
                      </Link>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {canAgenda && (
              <HoverCard openDelay={180} closeDelay={120}>
                <HoverCardTrigger asChild>
                  <Link
                    to="/intranet/agenda"
                    data-tour="nav-agenda"
                    aria-label={agendaLabel}
                    className={`relative inline-flex items-center justify-center p-2 rounded-md hover:text-primary hover:bg-secondary transition-colors ${reminderCount > 0 ? "text-primary" : "text-foreground/70"}`}
                  >
                    <CalendarDays className="w-4 h-4" />
                    {reminderCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-white ring-2 ring-background">
                        {reminderCount > 9 ? "9+" : reminderCount}
                      </span>
                    )}
                  </Link>
                </HoverCardTrigger>
                <HoverCardContent align="end" sideOffset={8} className="w-[360px] overflow-hidden p-0">
                  <div className="border-b border-border px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div><p className="text-sm font-bold text-foreground">Próximas 24 horas</p><p className="mt-0.5 text-xs text-foreground/45">Agenda Sentix e calendários sincronizados</p></div>
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{reminderCount}</span>
                    </div>
                  </div>
                  {reminderCount === 0 ? (
                    <div className="px-4 py-7 text-center"><CalendarDays className="mx-auto mb-2 h-7 w-7 text-foreground/20" /><p className="text-sm text-foreground/45">Nenhum compromisso nas próximas 24 horas.</p></div>
                  ) : (
                    <div className="max-h-[320px] divide-y divide-border overflow-y-auto">
                      {calendarReminders.map((reminder) => {
                        const isSentixCard = reminder.source === "sentix" && String(reminder.id || "").startsWith("card:");
                        const isTicket = String(reminder.id || "").startsWith("ticket:");
                        const cardId = isSentixCard ? String(reminder.id).replace(/^card:/, "") : "";
                        const handleOpen = () => {
                          if (isTicket) {
                            window.localStorage.setItem("sentix-open-ticket", reminder.ticket_id);
                            if (reminder.client_id) navigate(`/intranet/clientes/${reminder.client_id}`);
                            return;
                          }
                          if (isSentixCard) window.localStorage.setItem("sentix-agenda-open-card", cardId);
                          navigate("/intranet/agenda");
                        };
                        return (
                          <button type="button" key={reminder.id || `${reminder.subject}:${reminder.start}`} onClick={handleOpen} className="flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/60 focus:bg-secondary/60 focus:outline-none">
                            <span className="mt-1 h-9 w-1 shrink-0 rounded-full" style={{ backgroundColor: reminder.source_color || "#2563eb" }} />
                            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-foreground">{reminder.subject || "Compromisso"}</p><div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground/45"><span className="font-semibold" style={{ color: reminder.source_color || "#2563eb" }}>{reminderDateLabel(reminder.start)}</span><span>•</span><span className="truncate">{reminder.source_name || (reminder.provider === "google" ? "Google Agenda" : reminder.provider === "outlook" ? "Outlook" : "Agenda Sentix")}</span></div></div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <Link to="/intranet/agenda" className="block border-t border-border px-4 py-2.5 text-center text-xs font-semibold text-primary hover:bg-primary/5">Abrir agenda completa</Link>
                </HoverCardContent>
              </HoverCard>
            )}
            {can("sustainability.read") && (
              <Link
                to="/intranet/sustentabilidade"
                data-tour="nav-sustainability"
                aria-label="Abrir painel TI Verde"
                title="TI Verde"
                className="inline-flex items-center justify-center rounded-md p-2 text-foreground/70 transition-colors hover:bg-emerald-500/10 hover:text-emerald-600"
              >
                <Leaf className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
            {isAdmin && (
              <button
                onClick={() => setDemoPanelOpen(true)}
                data-tour="demo-mode"
                aria-label={demoMode ? "Modo demonstração ativo; abrir controles" : "Abrir modo demonstração"}
                aria-pressed={demoMode}
                className={`relative inline-flex items-center justify-center p-2 rounded-md transition-colors ${demoMode ? "text-amber-500 bg-amber-500/10" : "text-foreground/70 hover:text-primary hover:bg-secondary"}`}
                title={demoMode ? "Modo demonstração ativo" : "Modo demonstração"}
              >
                <FlaskConical className="w-4 h-4" />
              </button>
            )}
            <span data-tour="notifications"><NotificationCenter /></span>
            <TutorialSystem />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button data-tour="user-menu" aria-label="Abrir menu do usuário" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                  <UserIcon className="w-4 h-4" />
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent data-tour="account-menu-options" align="end" className="w-48">
                {isAdmin && (
                  <>
                    <DropdownMenuItem data-tour="account-push" onClick={enablePush} className="cursor-pointer">
                      <Bell className={`w-4 h-4 mr-2 ${pushEnabled ? "text-green-600" : ""}`} />
                      {pushEnabled ? "Push ativado" : "Ativar Push"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem data-tour="account-theme" onClick={toggleTheme} className="cursor-pointer">
                  {theme === "dark" ? <Sun className="w-4 h-4 mr-2" /> : <Moon className="w-4 h-4 mr-2" />}
                  {theme === "dark" ? "Modo claro" : "Modo escuro"}
                </DropdownMenuItem>
                <DropdownMenuItem data-tour="account-feedback" onClick={() => setFeedbackOpen(true)} className="cursor-pointer">
                  <MessageSquare className="w-4 h-4 mr-2" /> Feedback
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem data-tour="account-password" onClick={() => setShowChangePassword(true)} className="cursor-pointer">
                  <KeyRound className="w-4 h-4 mr-2" /> Alterar Senha
                </DropdownMenuItem>
                <DropdownMenuItem data-tour="account-site" asChild>
                  <Link to="/" className="cursor-pointer">
                    <ExternalLink className="w-4 h-4 mr-2" /> Ver site
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-destructive focus:text-destructive">
                  <LogOut className="w-4 h-4 mr-2" /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} data-tour="page-content" className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        <Outlet />
      </main>
      <ChangePasswordModal open={showChangePassword} onOpenChange={setShowChangePassword} />
      <DemoControlPanel open={demoPanelOpen} onOpenChange={setDemoPanelOpen} />
      <FeedbackButton open={feedbackOpen} onOpenChange={setFeedbackOpen} hideTrigger />

      {!isAdmin && (
        <UserVaultModal open={vaultOpen} onClose={() => setVaultOpen(false)} />
      )}

      {showWarning && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm bg-background rounded-lg border border-primary/30 shadow-lg p-4 flex items-start gap-3">
          <Clock className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">Sessão expirando</p>
            <p className="text-xs text-foreground/60 mt-0.5">
              Você será desconectado em 1 minuto por inatividade. Clique para continuar.
            </p>
            <button
              onClick={dismissWarning}
              className="mt-2 text-xs font-semibold text-primary hover:text-primary/80"
            >
              Continuar conectado
            </button>
          </div>
        </div>
      )}
    </div>
  );
}