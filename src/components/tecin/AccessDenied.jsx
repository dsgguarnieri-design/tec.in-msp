import React from "react";
import { ShieldX } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

// Tela exibida quando o usuário não tem permissão para acessar uma área.
export default function AccessDenied({ message }) {
  const { pathname } = useLocation();
  const backTo = pathname.startsWith("/m") ? "/m" : "/intranet";
  return (
    <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
      <div className="p-4 rounded-full bg-destructive/10 mb-4">
        <ShieldX className="w-10 h-10 text-destructive" />
      </div>
      <h2 className="text-xl font-heading font-bold text-foreground">Acesso restrito</h2>
      <p className="text-sm text-foreground/60 mt-2 max-w-sm">
        {message || "Você não tem permissão para acessar esta área. Solicite acesso ao administrador."}
      </p>
      <Link to={backTo} className="mt-4 text-sm font-semibold text-primary hover:underline">
        Voltar ao painel
      </Link>
    </div>
  );
}