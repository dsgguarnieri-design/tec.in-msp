import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Users, Loader2, Trash2, Shield, User as UserIcon, Briefcase, Pencil, Building2 } from "lucide-react";
import BulkInvite from "@/components/tecin/BulkInvite";
import EditUserDialog from "@/components/tecin/EditUserDialog";

export default function UserManagement() {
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

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke('listUsers', {});
      setUsers(res.data.users);
      setError("");
    } catch (err) {
      setError(err.response?.data?.error || err.message || "Erro ao carregar usuários.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
    base44.entities.Client.list("-name", 500).then(setClients).catch(() => {});
  }, []);

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setError("");
    setSuccess("");
    setInviting(true);
    try {
      const inviteRole = role === "gestor" ? "user" : role;
      await base44.users.inviteUser(email.trim(), inviteRole);
      await base44.entities.InvitedEmail.create({ email: email.trim().toLowerCase(), role, client_id: clientId || undefined, used: false });
      const clientName = clients.find(c => c.id === clientId)?.name;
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
    try {
      await base44.functions.invoke('deleteUser', { userId });
      loadUsers();
    } catch (err) {
      setError(err.response?.data?.error || err.message || "Erro ao excluir usuário.");
    }
  };

  return (
    <div>
      <div className="mb-8">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// USUÁRIOS</div>
        <h1 className="text-2xl font-heading font-bold text-foreground">Gerenciar Usuários</h1>
        <p className="text-sm text-foreground/60 mt-1">Convite e gerencie quem pode acessar a intranet.</p>
      </div>

      {/* Invite form */}
      <div className="bg-card rounded-xl border border-border p-6 mb-6">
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

      {/* Bulk invite */}
      <BulkInvite onDone={loadUsers} />

      {/* User list */}
      <div className="bg-card rounded-xl border border-border p-6">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-heading font-bold text-foreground">Usuários Cadastrados</h2>
        </div>
        {loading ? (
          <div className="text-center py-8 text-foreground/50">Carregando...</div>
        ) : users.length === 0 ? (
          <div className="text-center py-8 text-foreground/50">Nenhum usuário encontrado.</div>
        ) : (
          <div className="space-y-2">
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`p-2 rounded-md ${u.role === "admin" ? "bg-primary/10" : u.role === "gestor" ? "bg-blue-50" : "bg-secondary"}`}>
                    {u.role === "admin"
                      ? <Shield className="w-4 h-4 text-primary" />
                      : u.role === "gestor"
                        ? <Briefcase className="w-4 h-4 text-blue-600" />
                        : <UserIcon className="w-4 h-4 text-foreground/50" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-foreground truncate">{u.display_name || u.full_name || u.email}</div>
                    <div className="text-xs text-foreground/50 truncate">{u.email}</div>
                    <div className="text-xs text-foreground/50 capitalize">{u.role === "admin" ? "Administrador" : u.role === "gestor" ? "Gestor" : "Usuário"}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => { setEditingUser(u); setEditOpen(true); }}
                    className="p-2 rounded-md hover:bg-secondary transition-colors"
                    title="Editar"
                  >
                    <Pencil className="w-4 h-4 text-foreground/50" />
                  </button>
                  <button
                    onClick={() => handleDelete(u.id, u.email)}
                    className="p-2 rounded-md hover:bg-destructive/10 transition-colors"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </button>
                </div>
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
    </div>
  );
}