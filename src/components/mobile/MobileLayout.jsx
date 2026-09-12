import React, { useState, useCallback } from "react";
import { Outlet, Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useIdleTimeout } from "@/hooks/useIdleTimeout";
import { LogOut, ExternalLink, Home, ListOrdered, Bot, Menu, X, Share2, Users, Clock, User, Bell, Cpu, Activity, ShieldCheck, Shield, Moon, Sun, KeyRound, MessageSquare, CalendarDays, Boxes, Leaf } from "lucide-react";
import FeedbackButton from "@/components/tecin/FeedbackButton";
import NotificationCenter from "@/components/tecin/NotificationCenter";
import UserVaultModal from "@/components/tecin/UserVaultModal";
import { useTicketNotifications } from "@/hooks/useTicketNotifications";
import { useTheme } from "@/hooks/useTheme";
import { hasPermission } from "@/utils/permissions";
import TutorialSystem from "@/components/tecin/tutorial/TutorialSystem";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

export default function MobileLayout() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isGestor = user?.role === "gestor" || user?.role === "tecnico";
  const canManageQueue = isAdmin;
  const canViewMonitoring = isAdmin || isGestor;
  const can = (k) => hasPermission(user, k);
  const canAssets = can("assets.read");
  const canMonitoring = can("monitoring.read");
  const canBackup = can("backup.read");
  const canVault = can("vault.read");
  const canSecurity = can("security.read");
  const canShare = can("clients.write") || can("users.write");
  const canUsers = can("users.read");
  const canAgent = can("agent.use");
  const canAgenda = can("agenda.read");
  const [showMenu, setShowMenu] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();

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

  const userName = user?.display_name || user?.full_name || user?.email;

  const { pushEnabled, enablePush } = useTicketNotifications();

  const bottomTabs = [
    { to: "/m", label: "Início", icon: Home, show: true, exact: true },
    { to: "/m/fila", label: "Fila", icon: ListOrdered, show: canManageQueue },
    { to: "/m/assistente", label: "Assistente", icon: Bot, show: canAgent },
    { to: "/m/cofre", label: "Cofre", icon: KeyRound, show: canVault, openVault: !isAdmin },
  ].filter(t => t.show);

  const isActive = (tab) => tab.exact ? location.pathname === tab.to : location.pathname.startsWith(tab.to);

  return (
    <div className={`min-h-screen bg-background flex flex-col ${theme === "dark" ? "dark" : ""}`}>
      {/* Top bar */}
      <header className="sticky top-0 z-30 bg-background border-b border-border shadow-sm">
        <div className="px-4 py-2 flex items-center justify-between">
          <Link to="/m" className="flex items-center">
            <img src={LOGO_URL} alt="TEC.IN MSP" className="h-10 w-auto" />
          </Link>
          <div className="flex items-center gap-1">
            <span data-tour="notifications"><NotificationCenter /></span>
            <TutorialSystem mobile />
            <button
              onClick={() => setShowMenu(true)}
              className="p-2 rounded-md hover:bg-secondary transition-colors"
              aria-label="Abrir menu"
              aria-expanded={showMenu}
              aria-controls="mobile-side-menu"
            >
              <Menu className="w-6 h-6 text-foreground" />
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <main id="main-content" tabIndex={-1} data-tour="page-content" className="flex-1 px-4 py-4 pb-24">
        <Outlet />
      </main>

      {/* Bottom navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-background border-t border-border shadow-lg">
        <div className="flex items-center justify-around max-w-md mx-auto">
          {bottomTabs.map(tab => {
            const Icon = tab.icon;
            const active = isActive(tab);
            if (tab.openVault) {
              return (
                <button
                  key={tab.to}
                  onClick={() => setVaultOpen(true)}
                  className="flex flex-col items-center gap-0.5 py-2.5 px-4 min-w-[64px] text-foreground/50"
                  aria-label="Abrir Meu Cofre"
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-medium">{tab.label}</span>
                </button>
              );
            }
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={`flex flex-col items-center gap-0.5 py-2.5 px-4 min-w-[64px] transition-colors ${active ? "text-primary" : "text-foreground/50"}`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{tab.label}</span>
              </Link>
            );
          })}
          <button
            onClick={() => setShowMenu(true)}
            className="flex flex-col items-center gap-0.5 py-2.5 px-4 min-w-[64px] text-foreground/50"
            aria-label="Abrir mais opções"
            aria-expanded={showMenu}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] font-medium">Mais</span>
          </button>
        </div>
      </nav>

      {/* Slide-out menu */}
      {showMenu && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-foreground/40 backdrop-blur-sm" onClick={() => !showWarning && setShowMenu(false)} />
          <div id="mobile-side-menu" role="dialog" aria-modal="true" aria-label="Menu do usuário" className="absolute right-0 top-0 bottom-0 w-72 max-w-[85vw] bg-background shadow-xl flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-border">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-foreground truncate">{userName}</div>
                  <div className="text-xs text-foreground/50 capitalize">{user?.role || "usuário"}</div>
                </div>
              </div>
              <button onClick={() => setShowMenu(false)} aria-label="Fechar menu" className="p-2 rounded-md hover:bg-secondary transition-colors shrink-0">
                <X className="w-5 h-5 text-foreground/50" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-2">
              <Link to="/m" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                <Home className="w-4 h-4 text-foreground/60" />
                <span className="text-sm text-foreground">Início</span>
              </Link>
              {canManageQueue && (
                <Link to="/m/fila" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <ListOrdered className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Fila de Atendimentos</span>
                </Link>
              )}
              {canAgent && (
                <Link to="/m/assistente" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <Bot className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Assistente</span>
                </Link>
              )}
              {canAgenda && (
                <Link to="/m/agenda" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <CalendarDays className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Agenda</span>
                </Link>
              )}
              {canVault && (isAdmin ? (
                <Link to="/m/cofre" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <KeyRound className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Cofre</span>
                </Link>
              ) : (
                <button
                  onClick={() => { setShowMenu(false); setVaultOpen(true); }}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors text-left"
                >
                  <KeyRound className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Meu Cofre</span>
                </button>
              ))}
              {canAssets && (
                <Link to="/m/ativos" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <Cpu className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Ativos</span>
                </Link>
              )}
              {can("patrimonio.read") && (
                <Link to="/m/patrimonio" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <Boxes className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Patrimônio</span>
                </Link>
              )}
              {can("sustainability.read") && (
                <Link to="/m/sustentabilidade" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <Leaf className="w-4 h-4 text-emerald-600" />
                  <span className="text-sm text-foreground">TI Verde</span>
                </Link>
              )}
              {canMonitoring && (
                <Link to="/m/monitoramento" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <Activity className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Monitoramento</span>
                </Link>
              )}
              {canBackup && (
                <Link to="/m/backup" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <ShieldCheck className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Backup</span>
                </Link>
              )}
              {canSecurity && (
                <Link to="/m/seguranca" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <Shield className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Segurança</span>
                </Link>
              )}
              {canShare && (
                <Link to="/m/compartilhar" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <Share2 className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Compartilhar</span>
                </Link>
              )}
              {canUsers && (
                <Link to="/m/usuarios" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                  <Users className="w-4 h-4 text-foreground/60" />
                  <span className="text-sm text-foreground">Usuários</span>
                </Link>
              )}
              <button
                onClick={toggleTheme}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors text-left"
              >
                {theme === "dark" ? <Sun className="w-4 h-4 text-foreground/60" /> : <Moon className="w-4 h-4 text-foreground/60" />}
                <span className="text-sm text-foreground">{theme === "dark" ? "Modo Claro" : "Modo Escuro"}</span>
              </button>

              <div className="border-t border-border my-2" />
              {isAdmin && (
                <button
                  onClick={() => { enablePush(); }}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors text-left"
                >
                  <div className="relative">
                    <Bell className="w-4 h-4 text-foreground/60" />
                    {pushEnabled && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-green-500" />
                    )}
                  </div>
                  <span className="text-sm text-foreground">
                    {pushEnabled ? "Notificações Push ativas" : "Ativar notificações Push"}
                  </span>
                </button>
              )}

              <button
                onClick={() => { setShowMenu(false); setFeedbackOpen(true); }}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors text-left"
              >
                <MessageSquare className="w-4 h-4 text-foreground/60" />
                <span className="text-sm text-foreground">Feedback</span>
              </button>
              <Link to="/" onClick={() => setShowMenu(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors">
                <ExternalLink className="w-4 h-4 text-foreground/60" />
                <span className="text-sm text-foreground">Ver site público</span>
              </Link>
              <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-destructive/5 transition-colors text-left">
                <LogOut className="w-4 h-4 text-destructive" />
                <span className="text-sm text-destructive">Sair</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <FeedbackButton open={feedbackOpen} onOpenChange={setFeedbackOpen} hideTrigger />

      {!isAdmin && (
        <UserVaultModal open={vaultOpen} onClose={() => setVaultOpen(false)} />
      )}

      {showWarning && (
        <div className="fixed bottom-24 left-4 right-4 z-[60] max-w-sm bg-background rounded-lg border border-primary/30 shadow-lg p-4 flex items-start gap-3 mx-auto">
          <Clock className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">Sessão expirando</p>
            <p className="text-xs text-foreground/60 mt-0.5">Você será desconectado em 1 minuto por inatividade. Clique para continuar.</p>
            <button onClick={() => setShowWarning(false)} className="mt-2 text-xs font-semibold text-primary hover:text-primary/80">
              Continuar conectado
            </button>
          </div>
        </div>
      )}
    </div>
  );
}