import React, { useState, useCallback, useEffect } from "react";
import { Outlet, Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useIdleTimeout } from "@/hooks/useIdleTimeout";
import { isMobileDevice } from "@/utils/isMobile";
import { LogOut, ExternalLink, LayoutDashboard, Share2, Users, Bot, Clock, Bell, Cpu, KeyRound, Settings, ChevronDown, User as UserIcon, Activity, ShieldCheck, Shield, Moon, Sun, Mail, Building2, MessageSquare, CalendarDays } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import FeedbackButton from "@/components/tecin/FeedbackButton";
import NotificationCenter from "@/components/tecin/NotificationCenter";
import ChangePasswordModal from "@/components/tecin/ChangePasswordModal";
import UserVaultModal from "@/components/tecin/UserVaultModal";
import { useTicketNotifications } from "@/hooks/useTicketNotifications";
import { useSessionTimeoutChecker } from "@/hooks/useSessionTimeoutChecker";
import { useTheme } from "@/hooks/useTheme";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/f2f12c298_generated_image.png";

export default function IntranetLayout() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isGestor = user?.role === "gestor";
  const canViewMonitoring = isAdmin || isGestor;
  const [showWarning, setShowWarning] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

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

  useIdleTimeout(handleIdleTimeout, handleIdleWarning, true);

  const dismissWarning = () => setShowWarning(false);

  const { pushEnabled, enablePush } = useTicketNotifications();
  useSessionTimeoutChecker(isAdmin);

  return (
    <div className="min-h-screen bg-secondary/20">
      <header className="sticky top-0 z-40 bg-background border-b border-border shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-3">
              <img src={LOGO_URL} alt="Sentix IA" className="h-24 sm:h-28 lg:h-32 w-auto transition-all duration-300 dark:invert dark:mix-blend-screen" />
            </Link>
          </div>
          <nav className="flex items-center gap-1">
            <Link to="/intranet" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
              <LayoutDashboard className="w-4 h-4" />
              <span className="hidden md:inline">Painel</span>
            </Link>
            {isAdmin && (
              <Link to="/intranet/agenda" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <CalendarDays className="w-4 h-4" />
                <span className="hidden md:inline">Agenda</span>
              </Link>
            )}
            {canViewMonitoring && (
              <Link to="/intranet/ativos" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <Cpu className="w-4 h-4" />
                <span className="hidden md:inline">Ativos</span>
              </Link>
            )}
            {canViewMonitoring && (
              <Link to="/intranet/monitoramento" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <Activity className="w-4 h-4" />
                <span className="hidden md:inline">Monitoramento</span>
              </Link>
            )}
            {isAdmin && (
              <Link to="/intranet/backup" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden md:inline">Backup</span>
              </Link>
            )}
            {isAdmin ? (
              <Link to="/intranet/cofre" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <KeyRound className="w-4 h-4" />
                <span className="hidden md:inline">Cofre</span>
              </Link>
            ) : (
              <button onClick={() => setVaultOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <KeyRound className="w-4 h-4" />
                <span className="hidden md:inline">Meu Cofre</span>
              </button>
            )}
            {(isAdmin || isGestor) && (
              <Link to="/intranet/seguranca" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                <Shield className="w-4 h-4" />
                <span className="hidden md:inline">Segurança</span>
              </Link>
            )}
            {isAdmin && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                    <Settings className="w-4 h-4" />
                    <span className="hidden md:inline">Gerenciar</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem asChild>
                    <Link to="/intranet/empresas" className="cursor-pointer">
                      <Building2 className="w-4 h-4 mr-2" /> Empresas
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/intranet/compartilhar" className="cursor-pointer">
                      <Share2 className="w-4 h-4 mr-2" /> Compartilhar
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/intranet/assistente" className="cursor-pointer">
                      <Bot className="w-4 h-4 mr-2" /> Assistente
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/intranet/divulgacao" className="cursor-pointer">
                      <Mail className="w-4 h-4 mr-2" /> Divulgação
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/intranet/usuarios" className="cursor-pointer">
                      <Users className="w-4 h-4 mr-2" /> Usuários
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <NotificationCenter />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm text-foreground/70 hover:text-primary hover:bg-secondary transition-colors">
                  <UserIcon className="w-4 h-4" />
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {isAdmin && (
                  <>
                    <DropdownMenuItem onClick={enablePush} className="cursor-pointer">
                      <Bell className={`w-4 h-4 mr-2 ${pushEnabled ? "text-green-600" : ""}`} />
                      {pushEnabled ? "Push ativado" : "Ativar Push"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem onClick={toggleTheme} className="cursor-pointer">
                  {theme === "dark" ? <Sun className="w-4 h-4 mr-2" /> : <Moon className="w-4 h-4 mr-2" />}
                  {theme === "dark" ? "Modo claro" : "Modo escuro"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setFeedbackOpen(true)} className="cursor-pointer">
                  <MessageSquare className="w-4 h-4 mr-2" /> Feedback
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setShowChangePassword(true)} className="cursor-pointer">
                  <KeyRound className="w-4 h-4 mr-2" /> Alterar Senha
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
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
      <main className="max-w-7xl mx-auto px-6 py-8">
        <Outlet />
      </main>
      <ChangePasswordModal open={showChangePassword} onOpenChange={setShowChangePassword} />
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
