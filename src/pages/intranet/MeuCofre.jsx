import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import VaultGate from "@/components/tecin/VaultGate";
import ChangeVaultPasswordDialog from "@/components/tecin/ChangeVaultPasswordDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { KeyRound, Plus, Loader2, Building2, Users, History, ChevronRight } from "lucide-react";
import VaultCard from "@/components/tecin/VaultCard";

const CATEGORY_OPTIONS = [
  { value: "email", label: "E-mail" },
  { value: "servidor", label: "Servidor" },
  { value: "rede", label: "Rede" },
  { value: "nuvem", label: "Nuvem" },
  { value: "database", label: "Banco de Dados" },
  { value: "outro", label: "Outro" }
];

const emptyForm = { title: "", category: "outro", username: "", password: "", url: "", notes: "" };

export default function MeuCofre() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [clients, setClients] = useState([]);
  const [selectedClient, setSelectedClient] = useState(null);
  const [userList, setUserList] = useState([]);
  const [selectedUserEmail, setSelectedUserEmail] = useState(null);
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingCreds, setLoadingCreds] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [historyTarget, setHistoryTarget] = useState(null);
  const [unlocked, setUnlocked] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const homePath = location.pathname.startsWith("/m") ? "/m" : "/intranet";

  useEffect(() => {
    loadClients();
  }, []);

  const loadClients = async () => {
    setLoading(true);
    try {
      const list = await base44.entities.Client.list("name", 500);
      setClients(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const selectClient = (client) => {
    setSelectedClient(client);
    setSelectedUserEmail(null);
    setCredentials([]);
    // Usuários = e-mails no shared_with do cliente
    const emails = Array.isArray(client.shared_with) ? client.shared_with : [];
    setUserList(emails.map((email) => ({ email })));
  };

  const loadCredentials = async () => {
    if (!selectedClient || !selectedUserEmail) return;
    setLoadingCreds(true);
    try {
      const list = await base44.entities.CredentialVault.filter(
        { client_id: selectedClient.id, owner_email: selectedUserEmail },
        "-created_date",
        200
      );
      setCredentials(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingCreds(false);
    }
  };

  useEffect(() => {
    if (selectedUserEmail) loadCredentials();
  }, [selectedUserEmail]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const openEdit = (cred) => {
    setEditing(cred);
    setForm({
      title: cred.title || "",
      category: cred.category || "outro",
      username: cred.username || "",
      password: cred.password || "",
      url: cred.url || "",
      notes: cred.notes || ""
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        client_id: selectedClient.id,
        client_name: selectedClient.name,
        owner_email: selectedUserEmail,
        is_admin_created: true,
        created_by_email: user.email
      };
      if (editing) {
        await base44.entities.CredentialVault.update(editing.id, payload);
      } else {
        await base44.entities.CredentialVault.create({ ...payload, view_logs: [] });
      }
      setFormOpen(false);
      loadCredentials();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (credId) => {
    if (!confirm("Excluir esta credencial permanentemente?")) return;
    await base44.entities.CredentialVault.delete(credId);
    loadCredentials();
  };

  if (!isAdmin) {
    return (
      <div className="text-center py-16">
        <KeyRound className="w-12 h-12 text-foreground/20 mx-auto mb-3" />
        <p className="text-sm text-foreground/50">Acesso restrito a administradores.</p>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <>
        <VaultGate
          open={true}
          onUnlocked={() => setUnlocked(true)}
          onClose={() => navigate(homePath)}
          onChangePassword={() => setChangePasswordOpen(true)}
        />
        <ChangeVaultPasswordDialog
          open={changePasswordOpen}
          onOpenChange={setChangePasswordOpen}
        />
      </>
    );
  }

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button variant="outline" onClick={() => setChangePasswordOpen(true)}>
          <KeyRound className="w-4 h-4 mr-2" />
          Alterar senha do cofre
        </Button>
      </div>
      <div className="mb-6">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// COFRE ADMIN</div>
        <h1 className="text-2xl font-heading font-bold text-foreground flex items-center gap-2">
          <KeyRound className="w-6 h-6 text-primary" />
          Gerenciar Cofre de Senhas
        </h1>
        <p className="text-sm text-foreground/60 mt-1">
          Selecione uma empresa, depois o usuário, para gerenciar as credenciais que aparecerão no cofre dele.
        </p>
      </div>

      {loading ? (
        <div className="text-center py-12 text-foreground/50 flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin" /> Carregando empresas...
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-4">
          {/* Step 1: Companies */}
          <div className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 mb-3">
              <Building2 className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-heading font-bold text-foreground">1. Empresa</h2>
            </div>
            <div className="space-y-1 max-h-96 overflow-y-auto">
              {clients.length === 0 ? (
                <p className="text-xs text-foreground/50 py-4 text-center">Nenhuma empresa.</p>
              ) : (
                clients.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => selectClient(c)}
                    className={`w-full text-left rounded-lg border p-2.5 text-sm transition-colors ${
                      selectedClient?.id === c.id
                        ? "border-primary bg-primary/5 text-foreground"
                        : "border-border hover:bg-secondary text-foreground/70"
                    }`}
                  >
                    {c.name || c.company || "Sem nome"}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Step 2: Users */}
          <div className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-heading font-bold text-foreground">2. Usuário</h2>
            </div>
            {!selectedClient ? (
              <p className="text-xs text-foreground/50 py-4 text-center">Selecione uma empresa primeiro.</p>
            ) : userList.length === 0 ? (
              <p className="text-xs text-foreground/50 py-4 text-center">
                Nenhum usuário compartilhado com esta empresa. Use "Compartilhar" para adicionar usuários.
              </p>
            ) : (
              <div className="space-y-1 max-h-96 overflow-y-auto">
                {userList.map((u) => (
                  <button
                    key={u.email}
                    onClick={() => setSelectedUserEmail(u.email)}
                    className={`w-full text-left rounded-lg border p-2.5 transition-colors ${
                      selectedUserEmail === u.email
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-secondary"
                    }`}
                  >
                    <div className="text-sm font-medium text-foreground truncate">{u.email}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Step 3: Credentials */}
          <div className="bg-card rounded-xl border border-border p-4 lg:col-span-1">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-primary" />
                <h2 className="text-sm font-heading font-bold text-foreground">3. Credenciais</h2>
              </div>
              {selectedUserEmail && (
                <Button onClick={openCreate} size="sm">
                  <Plus className="w-3.5 h-3.5 mr-1" /> Nova
                </Button>
              )}
            </div>
            {!selectedUserEmail ? (
              <p className="text-xs text-foreground/50 py-4 text-center">Selecione um usuário.</p>
            ) : loadingCreds ? (
              <div className="text-center py-4 text-foreground/50 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
              </div>
            ) : credentials.length === 0 ? (
              <p className="text-xs text-foreground/50 py-4 text-center">Nenhuma credencial para este usuário.</p>
            ) : (
              <div className="space-y-2 max-h-[28rem] overflow-y-auto">
                {credentials.map((cred) => (
                  <div key={cred.id} className="relative group">
                    <VaultCard
                      credential={cred}
                      onEdit={openEdit}
                      onDelete={handleDelete}
                    />
                    <button
                      onClick={() => setHistoryTarget(cred)}
                      className="absolute top-2 left-2 p-1 rounded-md bg-background/90 backdrop-blur border border-border hover:bg-secondary transition-colors opacity-0 group-hover:opacity-100"
                      title="Histórico de visualizações"
                    >
                      <History className="w-3 h-3 text-foreground/50" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Breadcrumb for mobile */}
      {selectedUserEmail && (
        <div className="mt-4 flex items-center gap-1.5 text-xs text-foreground/50 flex-wrap">
          <span>{selectedClient?.name}</span>
          <ChevronRight className="w-3 h-3" />
          <span>{selectedUserEmail}</span>
          <ChevronRight className="w-3 h-3" />
          <span className="text-primary font-medium">{credentials.length} credencial(is)</span>
        </div>
      )}

      {/* Add/Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={(v) => !v && setFormOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-primary" />
              {editing ? "Editar Credencial" : "Nova Credencial"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="p-3 rounded-lg bg-primary/5 text-xs text-foreground/60">
              Inserindo para: <strong className="text-foreground">{selectedUserEmail}</strong> ({selectedClient?.name}).
              Esta credencial não poderá ser alterada pelo usuário.
            </div>
            <div>
              <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">O que é esta senha? *</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex: Login do painel, site X, e-mail Y..."
                required
              />
            </div>
            <div>
              <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Categoria</Label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Usuário/Login *</Label>
                <Input
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="login@exemplo.com"
                  required
                />
              </div>
              <div>
                <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Senha *</Label>
                <Input
                  type="text"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>
            <div>
              <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">URL (opcional)</Label>
              <Input
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div>
              <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Observações (opcional)</Label>
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={2}
                placeholder="Notas adicionais..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors resize-none"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
                {saving ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* History Dialog */}
      <Dialog open={!!historyTarget} onOpenChange={(v) => !v && setHistoryTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              Histórico de Visualizações
            </DialogTitle>
          </DialogHeader>
          {historyTarget && (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {Array.isArray(historyTarget.view_logs) && historyTarget.view_logs.length > 0 ? (
                [...historyTarget.view_logs].reverse().map((log, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground truncate">{log.user_name || log.user_email}</div>
                      <div className="text-xs text-foreground/50 truncate">{log.user_email}</div>
                    </div>
                    <div className="text-xs text-foreground/50 shrink-0">
                      {new Date(log.viewed_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-6 text-sm text-foreground/50">Nenhuma visualização registrada.</div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryTarget(null)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ChangeVaultPasswordDialog
        open={changePasswordOpen}
        onOpenChange={setChangePasswordOpen}
      />
    </div>
  );
}
