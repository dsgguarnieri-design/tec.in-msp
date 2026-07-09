import React from "react";
import { Outlet, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { LogOut, ExternalLink, LayoutDashboard, Share2, Users, Bot } from "lucide-react";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

export default function IntranetLayout() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const handleLogout = async () => {
    await base44.auth.logout("/login");
  };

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
    </div>
  );
}