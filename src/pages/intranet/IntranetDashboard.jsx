import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Plus, Search, Pencil, Trash2, ArrowRight, Users } from "lucide-react";
import ClientForm from "@/components/tecin/ClientForm";
import ServiceQueuePanel from "@/components/tecin/ServiceQueuePanel";

export default function IntranetDashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isGestor = user?.role === "gestor";
  const canEditCompany = isAdmin || isGestor;
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editClient, setEditClient] = useState(null);

  const loadClients = async () => {
    setLoading(true);
    try {
      const data = await base44.entities.Client.list("-updated_date", 200);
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

  const handleNew = () => { setEditClient(null); setFormOpen(true); };
  const handleEdit = (client) => { setEditClient(client); setFormOpen(true); };

  const handleDelete = async (id) => {
    if (!confirm("Excluir esta empresa? Todos os documentos associados também serão removidos.")) return;
    await base44.entities.ClientDocument.deleteMany({ client_id: id });
    await base44.entities.Client.delete(id);
    loadClients();
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// GESTÃO DA EMPRESA</div>
          <h1 className="text-2xl font-heading font-bold text-foreground">Painel da Intranet</h1>
        </div>
      </div>

      {isAdmin && <ServiceQueuePanel />}

      <div className="flex items-center justify-between gap-4 mb-6">
        <h2 className="text-lg font-heading font-bold text-foreground">Empresas</h2>
        {isAdmin && (
          <button
            onClick={handleNew}
            className="liquid-fill relative inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nova Empresa
          </button>
        )}
      </div>

      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por nome, empresa ou e-mail..."
          className="w-full rounded-md border border-input bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
        />
      </div>

      {loading ? (
        <div className="text-center py-12 text-foreground/50">Carregando...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <Users className="w-12 h-12 text-foreground/20 mx-auto mb-3" />
          <p className="text-foreground/50 mb-1">Nenhuma empresa cadastrada.</p>
          <p className="text-sm text-foreground/40">Clique em "Nova Empresa" para começar.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map(client => (
            <div
              key={client.id}
              className="bg-white rounded-lg border border-border p-5 hover:border-primary/30 hover:shadow-sm transition-all flex items-center justify-between gap-4"
            >
              <Link to={`/intranet/clientes/${client.id}`} className="flex-1 min-w-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center overflow-hidden shrink-0">
                    {client.logo_url ? (
                      <img src={client.logo_url} alt="" className="w-full h-full object-contain" />
                    ) : (
                      <span className="font-heading font-bold text-primary text-sm">
                        {client.name?.charAt(0)?.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground truncate">{client.name}</div>
                    <div className="text-xs text-foreground/50 truncate">
                      {client.company || "—"}{client.email ? ` · ${client.email}` : ""}
                    </div>
                  </div>
                </div>
              </Link>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${client.status === "active" ? "bg-primary/10 text-primary" : "bg-secondary text-foreground/50"}`}>
                  {client.status === "active" ? "Ativo" : "Inativo"}
                </span>
                {canEditCompany && (
                  <button onClick={() => handleEdit(client)} className="p-2 rounded-md hover:bg-secondary transition-colors" title="Editar">
                    <Pencil className="w-4 h-4 text-foreground/50" />
                  </button>
                )}
                {isAdmin && (
                  <button onClick={() => handleDelete(client.id)} className="p-2 rounded-md hover:bg-destructive/10 transition-colors" title="Excluir">
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </button>
                )}
                <Link to={`/intranet/clientes/${client.id}`} className="p-2 rounded-md hover:bg-secondary transition-colors" title="Ver detalhes">
                  <ArrowRight className="w-4 h-4 text-foreground/50" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <ClientForm client={editClient} open={formOpen} onOpenChange={setFormOpen} onSaved={loadClients} />
    </div>
  );
}