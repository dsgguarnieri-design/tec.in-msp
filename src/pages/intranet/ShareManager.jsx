import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Users, Save, CheckCircle2, Loader2 } from "lucide-react";
import UserPicker from "@/components/tecin/UserPicker";
import { useDemoFilter, useIsDemoMode } from "@/contexts/DemoModeContext";
import { buildDemoUsersFromClients } from "@/utils/demoUsers";

export default function ShareManager() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [clients, setClients] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [assigned, setAssigned] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const demoFilter = useDemoFilter();
  const isDemoMode = useIsDemoMode();

  useEffect(() => {
    const loadData = async () => {
      try {
        const c = await base44.entities.Client.filter(demoFilter, "-updated_date", 200);
        if (isDemoMode) {
          setUsers(buildDemoUsersFromClients(c));
          setClients(c);
          return;
        }
        const res = await base44.functions.invoke('listUsers', {});
        const u = res.data.users;
        const filtered = u.filter((x) => x.email !== user?.email);
        setUsers(filtered);
        setClients(c);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [JSON.stringify(demoFilter), isDemoMode]);

  const selectedUser = users.find((x) => x.id === selectedUserId);

  const usersWithCompanies = useMemo(() => users.map((listedUser) => {
    const normalizedEmail = listedUser.email?.toLowerCase();
    const assignedCompanies = clients
      .filter((client) => (client.shared_with || []).some(
        (sharedEmail) => sharedEmail.toLowerCase() === normalizedEmail
      ))
      .map((client) => client.name || client.company || "Sem nome");

    return { ...listedUser, assigned_companies: assignedCompanies };
  }), [users, clients]);

  useEffect(() => {
    if (!selectedUser) {
      setAssigned(new Set());
      return;
    }
    const shared = new Set(
      clients
        .filter((c) => (c.shared_with || []).some(
          (sharedEmail) => sharedEmail.toLowerCase() === selectedUser.email.toLowerCase()
        ))
        .map((c) => c.id)
    );
    setAssigned(shared);
    setSaved(false);
  }, [selectedUserId]);

  const toggle = (clientId) => {
    setSaved(false);
    setAssigned((prev) => {
      const next = new Set(prev);
      if (next.has(clientId)) next.delete(clientId);
      else next.add(clientId);
      return next;
    });
  };

  const handleSave = async () => {
    if (!selectedUser) return;
    setSaving(true);
    setSaved(false);
    try {
      const updates = clients.map((c) => {
        const shouldShare = assigned.has(c.id);
        const currentlyShared = (c.shared_with || []).some(
          (sharedEmail) => sharedEmail.toLowerCase() === selectedUser.email.toLowerCase()
        );
        if (shouldShare === currentlyShared) return null;
        const newShared = shouldShare
          ? [...(c.shared_with || []), selectedUser.email]
          : (c.shared_with || []).filter((e) => e.toLowerCase() !== selectedUser.email.toLowerCase());
        return { id: c.id, shared_with: newShared };
      }).filter(Boolean);

      if (updates.length > 0) {
        await base44.entities.Client.bulkUpdate(updates);
        for (const u of updates) {
          const docs = await base44.entities.ClientDocument.filter({ client_id: u.id }, "-created_date", 200);
          if (docs.length > 0) {
            await base44.entities.ClientDocument.bulkUpdate(
              docs.map((d) => ({ id: d.id, shared_with: u.shared_with }))
            );
          }
          const nts = await base44.entities.ClientNote.filter({ client_id: u.id }, "-created_date", 200);
          if (nts.length > 0) {
            await base44.entities.ClientNote.bulkUpdate(
              nts.map((n) => ({ id: n.id, shared_with: u.shared_with }))
            );
          }
          const asts = await base44.entities.Asset.filter({ client_id: u.id }, "-created_date", 500);
          if (asts.length > 0) {
            await base44.entities.Asset.bulkUpdate(
              asts.map((a) => ({ id: a.id, shared_with: u.shared_with }))
            );
          }
        }
        const updated = clients.map((c) => {
          const u = updates.find((x) => x.id === c.id);
          return u ? { ...c, shared_with: u.shared_with } : c;
        });
        setClients(updated);
      }

      // Recalcula a audiência dos chamados: gestores recebem os chamados da
      // empresa; usuários comuns continuam restritos aos próprios chamados.
      // Ignorado em modo demo (não há chamados reais para reparar).
      if (!isDemoMode) {
        const repairResponse = await base44.functions.invoke("repairTicketAccess", {});
        if (!repairResponse.data?.success) {
          throw new Error(repairResponse.data?.error || "Não foi possível atualizar o acesso aos chamados.");
        }
      }
      setSaved(true);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors";

  if (loading) {
    return (
      <div className="text-center py-12 text-foreground/50 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
      </div>
    );
  }

  return (
    <div data-tour="sharing-page">
      <div data-tour="sharing-header" className="mb-8">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// COMPARTILHAMENTO</div>
        <h1 className="text-2xl font-heading font-bold text-foreground">Gerenciar Visibilidade de Empresas</h1>
        <p className="text-sm text-foreground/60 mt-1">
          Selecione um usuário e marque quais empresas ele poderá visualizar no painel dele.
        </p>
      </div>

      <div data-tour="sharing-user"><UserPicker users={usersWithCompanies} selectedUserId={selectedUserId} onSelect={setSelectedUserId} /></div>

      {selectedUser && (
        <div className="bg-card rounded-xl border border-border p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-heading font-bold text-foreground">
                Empresas de {selectedUser.full_name || selectedUser.email}
              </h2>
              <p className="text-xs text-foreground/50">
                {assigned.size} de {clients.length} empresa(s) selecionada(s)
              </p>
            </div>
            <button
              onClick={handleSave}
              disabled={saving}
              className="liquid-fill relative inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? "Salvando..." : "Salvar"}
            </button>
          </div>

          {saved && (
            <div className="mb-4 flex items-center gap-2 text-sm text-primary bg-primary/10 rounded-lg px-4 py-3">
              <CheckCircle2 className="w-4 h-4" />
              Permissões de visualização atualizadas com sucesso!
            </div>
          )}

          {clients.length === 0 ? (
            <div className="text-center py-10">
              <Users className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
              <p className="text-sm text-foreground/50">Nenhuma empresa cadastrada.</p>
            </div>
          ) : (
            <div className="grid gap-2">
              {clients.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-3 rounded-lg border border-border p-3 hover:border-primary/30 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={assigned.has(c.id)}
                    onChange={() => toggle(c.id)}
                    className="w-4 h-4 rounded border-input text-primary focus:ring-primary/30"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-foreground truncate">{c.name}</div>
                    <div className="text-xs text-foreground/50 truncate">
                      {c.company || "—"}{c.email ? ` · ${c.email}` : ""}
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${c.status === "active" ? "bg-primary/10 text-primary" : "bg-secondary text-foreground/50"}`}>
                    {c.status === "active" ? "Ativo" : "Inativo"}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
