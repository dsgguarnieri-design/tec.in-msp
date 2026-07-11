import React, { useState, useCallback, useEffect } from "react";
import { Outlet, Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useIdleTimeout } from "@/hooks/useIdleTimeout";
import { isMobileDevice } from "@/utils/isMobile";
import { LogOut, ExternalLink, LayoutDashboard, Share2, Users, Bot, Clock, Bell } from "lucide-react";
import FeedbackButton from "@/components/tecin/FeedbackButton";
import { useTicketNotifications } from "@/hooks/useTicketNotifications";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

export default function IntranetLayout() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [showWarning, setShowWarning] = useState(false);
  const navigate = useNavigate();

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

  const { pushEnabled, enablePush, whatsappConnected, whatsappConnectUrl, testNotification } = useTicketNotifications();

  return (
    <div className="min-h-screen bg-secondary/20">
      <header className="sticky top-0 z-40 bg-white border-b border-border shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/" className="flex items-center gap-3">
              <img src={LOGO_URL} alt="TEC.IN MSP" className="h-32 sm:h-36 lg:h-44 w-auto transition-all duration-300" />
            </Link>
            <div className="hidden sm:block border-l border-border pl-4">
              <div className="font-mono-tech text-xs text-primary tracking-widest">// INTRANET</div>
            </div>
          </div>
          <nav className="flex items-center gap-5">
            <Link to="/intranet" className="flex items-center gap-1.5 text-sm text-foreground/70 hover:text-primary transition-colors">
              <LayoutDashboard className="w-4 h-4" />
              <span className="hidden sm:inline">Painel</span>
            </Link>
            {isAdmin && (
              <Link to="/intranet/compartilhar" className="flex items-center gap-1.5 text-sm text-foreground/70 hover:text-primary transition-colors">
                <Share2 className="w-4 h-4" />
                <span className="hidden sm:inline">Compartilhar</span>
              </Link>
            )}
            {isAdmin && (
              <Link to="/intranet/usuarios" className="flex items-center gap-1.5 text-sm text-foreground/70 hover:text-primary transition-colors">
                <Users className="w-4 h-4" />
                <span className="hidden sm:inline">Usuários</span>
              </Link>
            )}
            {isAdmin && (
              <Link to="/intranet/assistente" className="flex items-center gap-1.5 text-sm text-foreground/70 hover:text-primary transition-colors">
                <Bot className="w-4 h-4" />
                <span className="hidden sm:inline">Assistente</span>
              </Link>
            )}
            {isAdmin && (
              <>
                <button
                  onClick={enablePush}
                  className={`flex items-center gap-1.5 text-sm transition-colors ${pushEnabled ? "text-green-600" : "text-foreground/70 hover:text-primary"}`}
                  title={pushEnabled ? "Notificações push ativas" : "Clique para ativar notificações push no navegador"}
                >
                  <Bell className="w-4 h-4" />
                  <span className="hidden sm:inline">{pushEnabled ? "Push ON" : "Ativar Push"}</span>
                </button>
                <a
                  href={whatsappConnectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center gap-1.5 text-sm transition-colors ${whatsappConnected ? "text-green-600" : "text-foreground/70 hover:text-primary"}`}
                  title={whatsappConnected ? "Notificações WhatsApp ativas" : "Conectar WhatsApp para receber notificações de novos chamados"}
                >
                  <Bell className="w-4 h-4" />
                  <span className="hidden sm:inline">{whatsappConnected ? "WhatsApp ON" : "Notif. WhatsApp"}</span>
                </a>
                <button
                  onClick={testNotification}
                  className="flex items-center gap-1.5 text-sm text-foreground/70 hover:text-primary transition-colors"
                  title="Enviar notificação de teste"
                >
                  <Bell className="w-4 h-4" />
                  <span className="hidden sm:inline">Testar</span>
                </button>
              </>
            )}
            <FeedbackButton variant="header" />
            <Link to="/" className="flex items-center gap-1.5 text-sm text-foreground/70 hover:text-primary transition-colors">
              <ExternalLink className="w-4 h-4" />
              <span className="hidden sm:inline">Ver site</span>
            </Link>
            <button onClick={handleLogout} className="flex items-center gap-1.5 text-sm text-foreground/70 hover:text-primary transition-colors">
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </nav>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-6 py-8">
        <Outlet />
      </main>

      {showWarning && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm bg-white rounded-lg border border-primary/30 shadow-lg p-4 flex items-start gap-3">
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