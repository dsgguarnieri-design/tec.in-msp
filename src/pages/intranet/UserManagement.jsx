import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Users, Loader2, Trash2, Shield, User as UserIcon, Briefcase, Pencil, Building2, LockKeyhole, LockKeyholeOpen, Search, FilterX, Wrench, KeyRound } from "lucide-react";
import BulkInvite from "@/components/tecin/BulkInvite";
import EditUserDialog from "@/components/tecin/EditUserDialog";
import PermissionsModal from "@/components/tecin/PermissionsModal";
import { usePermission } from "@/hooks/usePermission";
import { useDemoFilter, useIsDemoMode } from "@/contexts/DemoModeContext";
import { buildDemoUsersFromClients } from "@/utils/demoUsers";

export default function UserManagement() {
  const { user: currentUser } = useAuth();
  const { can } = usePermission();
  const canUsersWrite = can("users.write");
  const [users, setUsers] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("user");
  const [clientId, setClientId] = useState("");
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [permissionsUser, setPermissionsUser] = useState(null);
  const [changingStatusId, setChangingStatusId] = useState(null);
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const demoFilter = useDemoFilter();
  const isDemoMode = useIsDemoMode();

  const companiesByEmail = useMemo(() => {
    const result = new Map();
    for (const client of clients) {
      const companyName = client.name || client.company || "Sem nome";
      for (const sharedEmail of (client.shared_with || [])) {
        const normalizedEmail = sharedEmail.toLowerCase();
        const currentCompanies = result.get(normalizedEmail) || [];
        currentCompanies.push({ id: client.id, name: companyName });
        result.set(normalizedEmail, currentCompanies);
      }
    }
    return result;
  }, [clients]);

  const filteredUsers = useMemo(() => {
    const normalizedSearch = userSearch.trim().toLowerCase();
    return users.filter((managedUser) => {
      const userCompanies = companiesByEmail.get(managedUser.email?.toLowerCase()) || [];
      const roleLabel = managedUser.role === "admin" ? "administrador" : managedUser.role === "gestor" ? "gestor" : managedUser.role === "tecnico" ? "técnico" : "usuário";
      const searchableText = [
        managedUser.display_name,
        managedUser.full_name,
        managedUser.email,
        managedUser.role,
        roleLabel,
        ...userCompanies.map((company) => company.name)
      ].filter(Boolean).join(" ").toLowerCase();

      return (
        (!normalizedSearch || searchableText.includes(normalizedSearch)) &&
        (!roleFilter || managedUser.role === roleFilter) &&
        (!companyFilter || userCompanies.some((company) => company.id === companyFilter))
      );
    });
  }, [users, companiesByEmail, userSearch, roleFilter, companyFilter]);

  const hasActiveFilters = Boolean(userSearch || roleFilter || companyFilter);

  const clearFilters = () => {
    setUserSearch("");
    setRoleFilter("");
    setCompanyFilter("");
  };

  const loadUsers = async () => {
    setLoading(true);
    try {
      const clientList = await base44.entities.Client.filter(demoFilter, "-name", 500);
      setClients(clientList);
      if (isDemoMode) {
        setUsers(buildDemoUsersFromClients(clientList));
        setError("");
      } else {
        const res = await base44.functions.invoke('listUsers', {});
        setUsers(res.data.users);
        setError("");
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || "Erro ao carregar usuários.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [JSON.stringify(demoFilter), isDemoMode]);

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setError("");
    setSuccess("");
    setInviting(true);
    try {
      const inviteRole = role === "admin" ? "admin" : "user";
      await base44.users.inviteUser(email.trim(), inviteRole);
      await base44.entities.InvitedEmail.create({ email: email.trim().toLowerCase(), role, client_id: clientId || undefined, used: false });
      const clientName = clients.find(c => c.id === clientId)?.name;
      // E-mail complementar com o link direto de cadastro (o convite padrão cai na home)
      try {
        await base44.functions.invoke("sendInviteEmail", {
          email: email.trim(),
          role,
          clientName: clientName || undefined,
          appUrl: window.location.origin,
        });
      } catch (_) { /* convite da plataforma já foi enviado; e-mail complementar é best-effort */ }
      setSuccess(`Convite enviado para ${email.trim()}.${clientName ? ` Empresa "${clientName}" será compartilhada automaticamente após o cadastro.` : ""}`);
      setEmail("");
      setClientId("");
      loadUsers();
    } catch (err) {
      setError(err.message || "Erro ao convidar usuário.");
    } finally {
      setInviting(false);
    }
  };

  const handleDelete = async (userId, userEmail) => {
    if (!confirm(`Excluir o usuário ${userEmail}?`)) return;
    setError("");
    if (isDemoMode) {
      setUsers((current) => current.filter((item) => item.id !== userId));
      toast({ title: "Usuário removido", description: `${userEmail} (demonstração)` });
      return;
    }
    try {
      await base44.functions.invoke('deleteUser', { userId });
      loadUsers();
    } catch (err) {
      setError(err.response?.data?.error || err.message || "Erro ao excluir usuário.");
    }
  };

  const handleToggleBlocked = async (managedUser) => {
    const willBlock = !managedUser.disabled;
    const action = willBlock ? "bloquear" : "desbloquear";
    if (!confirm(`Deseja ${action} a conta ${managedUser.email}?`)) return;

    setError("");
    setSuccess("");
    setChangingStatusId(managedUser.id);
    if (isDemoMode) {
      setUsers((current) => current.map((item) => (
        item.id === managedUser.id ? { ...item, disabled: willBlock } : item
      )));
      setSuccess(`Conta de ${managedUser.email} ${willBlock ? "bloqueada" : "desbloqueada"} com sucesso.`);
      toast({ title: willBlock ? "Conta bloqueada" : "Conta desbloqueada", description: managedUser.email });
      setChangingStatusId(null);
      return;
    }
    try {
      const response = await base44.functions.invoke('updateUser', {
        userId: managedUser.id,
        disabled: willBlock
      });
      if (Boolean(response.data?.user?.disabled) !== willBlock) {
        throw new Error("A função updateUser ainda não foi publicada com a opção de bloqueio.");
      }
      setUsers((current) => current.map((item) => (
        item.id === managedUser.id ? { ...item, disabled: willBlock } : item
      )));
      setSuccess(`Conta de ${managedUser.email} ${willBlock ? "bloqueada" : "desbloqueada"} com sucesso.`);
      toast({
        title: willBlock ? "Conta bloqueada" : "Conta desbloqueada",
        description: managedUser.email
      });
    } catch (err) {
      const message = err.response?.data?.error || err.message || `Erro ao ${action} usuÃ¡rio.`;
      setError(message);
      toast({ title: `Não foi possível ${action} a conta`, description: message, variant: "destructive" });
    } finally {
      setChangingStatusId(null);
    }
  };

  return (
    <div data-tour="users-page">
      <div data-tour="users-header" className="mb-8">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// USUÁRIOS</div>
        <h1 className="text-2xl font-heading font-bold text-foreground">Gerenciar Usuários</h1>
        <p className="text-sm text-foreground/60 mt-1">Convite e gerencie quem pode acessar a intranet.</p>
      </div>

      {/* Invite form */}
      {canUsersWrite && !isDemoMode && (
      <div data-tour="users-invite" className="bg-card rounded-xl border border-border p-6 mb-6">
        <div className="flex items-center gap-2 mb-4">
          <UserPlus className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-heading font-bold text-foreground">Convidar Usuário</h2>
        </div>
        {error && <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">{error}</div>}
        {success && <div className="mb-4 p-3 rounded-lg bg-primary/10 text-primary text-sm">{success}</div>}
        <p className="text-xs text-foreground/50 mb-4">
          O usuário receberá um e-mail de convite para definir a própria senha. O perfil selecionado já será aplicado automaticamente.
        </p>
        <form onSubmit={handleInvite} className="grid sm:grid-cols-[1fr_auto_auto_auto] gap-3">
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">E-mail</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@empresa.com"
              required
            />
          </div>
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Perfil</Label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
            >
              <option value="user">Usuário</option>
              <option value="gestor">Gestor</option>
              <option value="tecnico">Técnico</option>
              <option value="admin">Administrador</option>
            </select>
          </div>
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Empresa (opcional)</Label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
            >
              <option value="">Sem empresa específica</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name || c.company || "Sem Nome"}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={inviting} className="h-10">
              {inviting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <UserPlus className="w-4 h-4 mr-2" />}
              {inviting ? "Enviando..." : "Convidar"}
            </Button>
          </div>
        </form>
        {clientId && (
          <div className="mt-3 flex items-center gap-1.5 text-xs text-primary bg-primary/5 rounded-lg px-3 py-2">
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>A empresa <strong>{clients.find(c => c.id === clientId)?.name}</strong> e seus ativos/documentos serão compartilhados automaticamente quando o usuário concluir o cadastro.</span>
          </div>
        )}
      </div>
      )}

      {/* Bulk invite */}
      {canUsersWrite && !isDemoMode && <BulkInvite onDone={loadUsers} />}

      {/* User list */}
      <div data-tour="users-list" className="bg-card rounded-xl border border-border p-6">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-heading font-bold text-foreground">Usuários Cadastrados</h2>
        </div>

        <div data-tour="users-filters" className="mb-4 grid gap-3 md:grid-cols-[minmax(220px,1fr)_180px_minmax(200px,260px)_auto]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" />
            <Input
              value={userSearch}
              onChange={(event) => setUserSearch(event.target.value)}
              placeholder="Buscar por nome, e-mail, perfil ou empresa..."
              className="pl-9"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            aria-label="Filtrar por perfil"
          >
            <option value="">Todos os perfis</option>
            <option value="admin">Administrador</option>
            <option value="gestor">Gestor</option>
            <option value="tecnico">Técnico</option>
            <option value="user">Usuário</option>
          </select>
          <select
            value={companyFilter}
            onChange={(event) => setCompanyFilter(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            aria-label="Filtrar por empresa"
          >
            <option value="">Todas as empresas</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>{client.name || client.company || "Sem nome"}</option>
            ))}
          </select>
          {hasActiveFilters && (
            <Button type="button" variant="outline" onClick={clearFilters} className="h-9 px-3">
              <FilterX className="h-4 w-4" />
              Limpar
            </Button>
          )}
        </div>

        {!loading && users.length > 0 && (
          <div className="mb-3 text-xs text-foreground/50">
            {filteredUsers.length} de {users.length} usuário(s) encontrado(s)
          </div>
        )}
        {loading ? (
          <div className="text-center py-8 text-foreground/50">Carregando...</div>
        ) : isDemoMode && users.length === 0 ? (
          <div className="text-center py-8">
            <Users className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
            <p className="text-sm text-foreground/50">Sem usuários fictícios para exibir.</p>
            <p className="text-xs text-foreground/40 mt-1">Gere dados demo no Painel de Controle para popular esta lista.</p>
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-8 text-foreground/50">Nenhum usuário encontrado.</div>
        ) : filteredUsers.length === 0 ? (
          <div className="text-center py-8 text-foreground/50">Nenhum usuário corresponde aos filtros selecionados.</div>
        ) : (
          <div className="space-y-2">
            {filteredUsers.map((u) => (
              <div key={u.id} className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${u.disabled ? "border-destructive/30 bg-destructive/5" : "border-border"}`}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2 rounded-md ${u.role === "admin" ? "bg-primary/10" : u.role === "gestor" ? "bg-blue-50" : u.role === "tecnico" ? "bg-emerald-50" : "bg-secondary"}`}>
                    {u.role === "admin"
                      ? <Shield className="w-4 h-4 text-primary" />
                      : u.role === "gestor"
                        ? <Briefcase className="w-4 h-4 text-blue-600" />
                        : u.role === "tecnico"
                          ? <Wrench className="w-4 h-4 text-emerald-600" />
                          : <UserIcon className="w-4 h-4 text-foreground/50" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="text-sm font-medium text-foreground truncate">{u.display_name || u.full_name || u.email}</div>
                      {u.disabled && (
                        <span className="shrink-0 rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-destructive">
                          Bloqueado
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-foreground/50 truncate">{u.email}</div>
                    <div className="text-xs text-foreground/50 capitalize">{u.role === "admin" ? "Administrador" : u.role === "gestor" ? "Gestor" : u.role === "tecnico" ? "Técnico" : "Usuário"}</div>
                    {(companiesByEmail.get(u.email?.toLowerCase()) || []).length > 0 && (
                      <div className="text-xs text-foreground/40 truncate">
                        {(companiesByEmail.get(u.email.toLowerCase()) || []).map((company) => company.name).join(", ")}
                      </div>
                    )}
                  </div>
                </div>
                {canUsersWrite && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleToggleBlocked(u)}
                    disabled={changingStatusId === u.id || u.id === currentUser?.id}
                    className={`p-2 rounded-md transition-colors disabled:opacity-50 ${u.disabled ? "hover:bg-green-500/10" : "hover:bg-amber-500/10"}`}
                    title={u.id === currentUser?.id ? "Você não pode bloquear sua própria conta" : u.disabled ? "Desbloquear conta" : "Bloquear conta"}
                  >
                    {changingStatusId === u.id
                      ? <Loader2 className="w-4 h-4 animate-spin text-foreground/50" />
                      : u.disabled
                        ? <LockKeyholeOpen className="w-4 h-4 text-green-600" />
                        : <LockKeyhole className="w-4 h-4 text-amber-600" />}
                  </button>
                  <button
                    onClick={() => { setEditingUser(u); setEditOpen(true); }}
                    className="p-2 rounded-md hover:bg-secondary transition-colors"
                    title="Editar"
                  >
                    <Pencil className="w-4 h-4 text-foreground/50" />
                  </button>
                  <button
                    onClick={() => setPermissionsUser(u)}
                    className="p-2 rounded-md hover:bg-primary/10 transition-colors"
                    title="Autorizações de acesso"
                  >
                    <KeyRound className="w-4 h-4 text-primary" />
                  </button>
                  <button
                    onClick={() => handleDelete(u.id, u.email)}
                    className="p-2 rounded-md hover:bg-destructive/10 transition-colors"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </button>
                </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <EditUserDialog
        user={editingUser}
        open={editOpen}
        onOpenChange={setEditOpen}
        onUserUpdated={loadUsers}
      />

      <PermissionsModal
        user={permissionsUser}
        onClose={() => setPermissionsUser(null)}
        onSaved={loadUsers}
      />
    </div>
  );
}