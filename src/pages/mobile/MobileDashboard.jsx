import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Plus, Search, Users, ChevronRight, Shield, ShieldAlert, ShieldOff, Bug, Database, CheckCircle, XCircle, Loader2, HardDrive, Clock, AlertTriangle } from "lucide-react";
import DashboardKpiBar from "@/components/tecin/DashboardKpiBar";
import DashboardSecuritySummary from "@/components/tecin/DashboardSecuritySummary";
import DashboardSlaWidget from "@/components/tecin/DashboardSlaWidget";
import DashboardBackupWidget from "@/components/tecin/DashboardBackupWidget";
import DashboardAssetsWidget from "@/components/tecin/DashboardAssetsWidget";
import ClientForm from "@/components/tecin/ClientForm";
import { PROD_FILTER } from "@/utils/prodFilter";

export default function MobileDashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const canEditCompany = isAdmin;
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editClient, setEditClient] = useState(null);

  const loadClients = async () => {
    setLoading(true);
    try {
      const data = await base44.entities.Client.filter(PROD_FILTER, "-updated_date", 200);
      setClients(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadClients(); }, []);

  const filtered = clients.filter(c =>
    c.name?.toLowerCase().includes(search.toLowerCase()) ||
    c.company?.toLowerCase().includes(search.toLowerCase()) ||
    c.email?.toLowerCase().includes(search.toLowerCase())
  );

  if (isAdmin) {
    return (
      <div className="space-y-4">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-0.5">// PAINEL</div>
          <h1 className="text-xl font-heading font-bold text-foreground">Painel Sentix IA</h1>
        </div>

        {/* KPI bar */}
        <DashboardKpiBar />

        {/* Security summary — links to security page */}
        <DashboardSecuritySummary />

        {/* Widgets row (vertical on mobile) */}
        <div className="space-y-3">
          <DashboardSlaWidget />
          <DashboardBackupWidget />
          <DashboardAssetsWidget />
        </div>

        {/* Quick client search */}
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-heading font-bold text-foreground">Empresas</h2>
            <Link to="/m/empresas" className="text-xs text-primary font-semibold">Ver todas →</Link>
          </div>
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar empresa..."
              className="w-full rounded-lg border border-input bg-input pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
          </div>
          {loading ? (
            <div className="text-center py-6 text-foreground/50">Carregando...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-8">
              <Users className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
              <p className="text-foreground/50 text-sm">Nenhuma empresa encontrada.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.slice(0, 5).map(client => (
                <Link
                  key={client.id}
                  to={`/m/clientes/${client.id}`}
                  className="block bg-card rounded-lg border border-border p-3 active:border-primary/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-white border border-border flex items-center justify-center overflow-hidden shrink-0">
                      {client.logo_url ? (
                        <img src={client.logo_url} alt="" className="w-full h-full object-contain" />
                      ) : (
                        <span className="font-heading font-bold text-primary text-xs">
                          {client.name?.charAt(0)?.toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground truncate text-sm">{client.name}</div>
                      <div className="text-xs text-foreground/50 truncate">
                        {client.company || "—"}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-foreground/30 shrink-0" />
                  </div>
                </Link>
              ))}
              {filtered.length > 5 && (
                <p className="text-center text-xs text-foreground/40 pt-2">
                  {filtered.length} empresas encontradas
                </p>
              )}
            </div>
          )}
        </div>

        {canEditCompany && (
          <button
            onClick={() => { setEditClient(null); setFormOpen(true); }}
            className="fixed right-4 bottom-24 z-20 w-14 h-14 rounded-full bg-primary text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform"
            title="Nova Empresa"
          >
            <Plus className="w-6 h-6" />
          </button>
        )}

        <ClientForm client={editClient} open={formOpen} onOpenChange={setFormOpen} onSaved={loadClients} />
      </div>
    );
  }

  // Non-admin view: full client list
  return (
    <div>
      <div className="mb-4">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-0.5">// EMPRESAS</div>
        <h1 className="text-xl font-heading font-bold text-foreground">Central de Clientes</h1>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar empresa..."
          className="w-full rounded-lg border border-input bg-input pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
        />
      </div>

      {loading ? (
        <div className="text-center py-12 text-foreground/50">Carregando...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <Users className="w-12 h-12 text-foreground/20 mx-auto mb-3" />
          <p className="text-foreground/50 mb-1">Nenhuma empresa encontrada.</p>
          {canEditCompany && <p className="text-sm text-foreground/40">Toque em + para adicionar.</p>}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(client => (
            <Link
              key={client.id}
              to={`/m/clientes/${client.id}`}
              className="block bg-card rounded-lg border border-border p-3 active:border-primary/40 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-white border border-border flex items-center justify-center overflow-hidden shrink-0">
                  {client.logo_url ? (
                    <img src={client.logo_url} alt="" className="w-full h-full object-contain" />
                  ) : (
                    <span className="font-heading font-bold text-primary text-sm">
                      {client.name?.charAt(0)?.toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-foreground truncate">{client.name}</div>
                  <div className="text-xs text-foreground/50 truncate">
                    {client.company || "—"}{client.email ? ` · ${client.email}` : ""}
                  </div>
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${
                  client.status === "active" ? "bg-primary/10 text-primary" : "bg-secondary text-foreground/50"
                }`}>
                  {client.status === "active" ? "Ativo" : "Inativo"}
                </span>
                <ChevronRight className="w-4 h-4 text-foreground/30 shrink-0" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {canEditCompany && (
        <button
          onClick={() => { setEditClient(null); setFormOpen(true); }}
          className="fixed right-4 bottom-24 z-20 w-14 h-14 rounded-full bg-primary text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform"
          title="Nova Empresa"
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      <ClientForm client={editClient} open={formOpen} onOpenChange={setFormOpen} onSaved={loadClients} />
    </div>
  );
}