import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Building2, ChevronRight, Loader2 } from "lucide-react";
import { useDemoFilter } from "@/contexts/DemoModeContext";

export default function DashboardClientsSummary({ onShowAll }) {
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const { pathname } = useLocation();
  const basePath = pathname.startsWith("/m/") ? "/m/clientes" : "/intranet/clientes";
  const demoFilter = useDemoFilter();

  useEffect(() => {
    const load = async () => {
      try {
        const data = await base44.entities.Client.filter(demoFilter, "-updated_date", 5);
        setClients(data);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    load();
    const unsub = base44.entities.Client.subscribe(load);
    return unsub;
  }, [JSON.stringify(demoFilter)]);

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-heading font-bold text-foreground">Empresas</h3>
        </div>
        <button onClick={onShowAll} className="text-xs text-primary hover:underline flex items-center gap-0.5">
          Gerenciar <ChevronRight className="w-3 h-3" />
        </button>
      </div>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-foreground/30" /></div>
      ) : clients.length === 0 ? (
        <p className="text-center text-sm text-foreground/40 py-4">Nenhuma empresa cadastrada.</p>
      ) : (
        <div className="space-y-1">
          {clients.map(client => (
            <Link
              key={client.id}
              to={`${basePath}/${client.id}`}
              className="flex items-center gap-3 py-2 px-2 -mx-2 rounded-lg hover:bg-secondary/50 transition-colors"
            >
              <div className="w-8 h-8 rounded-lg bg-white border border-border flex items-center justify-center overflow-hidden shrink-0">
                {client.logo_url ? (
                  <img src={client.logo_url} alt={`Logo de ${client.name || "empresa"}`} loading="lazy" decoding="async" className="w-full h-full object-contain" />
                ) : (
                  <span className="font-heading font-bold text-primary text-xs">
                    {client.name?.charAt(0)?.toUpperCase()}
                  </span>
                )}
              </div>
              <span className="text-sm font-medium text-foreground truncate flex-1">{client.name}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${client.status === "active" ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                {client.status === "active" ? "Ativo" : "Inativo"}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
