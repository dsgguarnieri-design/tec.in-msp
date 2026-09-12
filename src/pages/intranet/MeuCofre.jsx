import React, { useState, useEffect, useCallback, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import VaultGate from "@/components/tecin/VaultGate";
import ChangeVaultPasswordDialog from "@/components/tecin/ChangeVaultPasswordDialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { KeyRound, Plus, Loader2, Building2, Users, History, ChevronRight, Search, Lock, Download, ShieldCheck, Wand2, UserPlus, X } from "lucide-react";
import VaultCard from "@/components/tecin/VaultCard";
import VaultUserDialog from "@/components/tecin/VaultUserDialog";
import { passwordStrength } from "@/utils/passwordSecurity";
import { encryptExport, generateStrongPassword } from "@/utils/vaultCrypto";
import { toast } from "@/components/ui/use-toast";
import { useIsDemoMode, useDemoFilter } from "@/contexts/DemoModeContext";
import { buildDemoUsersFromClients } from "@/utils/demoUsers";

const CATEGORY_OPTIONS = [
  { value: "email", label: "E-mail" },
  { value: "servidor", label: "Servidor" },
  { value: "rede", label: "Rede" },
  { value: "nuvem", label: "Nuvem" },
  { value: "database", label: "Banco de Dados" },
  { value: "outro", label: "Outro" }
];

const STRENGTH_LABELS = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"];
const STRENGTH_COLORS = ["bg-red-500", "bg-orange-500", "bg-amber-500", "bg-lime-500", "bg-green-500"];

const AUTO_LOCK_MS = 5 * 60 * 1000; // 5 minutos

const emptyForm = { title: "", category: "outro", username: "", password: "", url: "", notes: "", expires_at: "", rotation_days: 0, replicate: false };

export default function MeuCofre() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [clients, setClients] = useState([]);
  const [userMap, setUserMap] = useState({});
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
  const [exportOpen, setExportOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [generatingExport, setGeneratingExport] = useState(false);
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const isDemoMode = useIsDemoMode();
  const demoFilter = useDemoFilter();
  const navigate = useNavigate();
  const location = useLocation();
  const homePath = location.pathname.startsWith("/m") ? "/m" : "/intranet";

  // === AUTO-LOCK por inatividade ===
  const lastActivityRef = React.useRef(Date.now());
  const resetActivity = useCallback(() => { lastActivityRef.current = Date.now(); }, []);

  useEffect(() => {
    if (!unlocked) return;
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, resetActivity, { passive: true }));
    const interval = setInterval(() => {
      if (Date.now() - lastActivityRef.current > AUTO_LOCK_MS) {
        setUnlocked(false);
        setSelectedUserEmail(null);
        setCredentials([]);
        toast({ title: "Cofre bloqueado", description: "Inatividade por 5 minutos." });
      }
    }, 10000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, resetActivity));
      clearInterval(interval);
    };
  }, [unlocked, resetActivity]);

  useEffect(() => {
    loadClients();
    loadUsers();
  }, [JSON.stringify(demoFilter)]);

  useEffect(() => {
    if (isDemoMode) setUnlocked(true);
  }, [isDemoMode]);

  const loadClients = useCallback(async () => {
    setLoading(true);
    try {
      const list = await base44.entities.Client.filter(demoFilter, "name", 500);
      setClients(list);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [JSON.stringify(demoFilter)]);

  const loadUsers = useCallback(async () => {
    try {
      if (isDemoMode) {
        const demoClients = await base44.entities.Client.filter(demoFilter, "name", 500);
        const demoUsers = buildDemoUsersFromClients(demoClients);
        const map = {};
        demoUsers.forEach((u) => { map[u.email.toLowerCase()] = u; });
        setUserMap(map);
        return;
      }
      const res = await base44.functions.invoke("listUsers");
      const map = {};
      (res.data?.users || []).forEach((u) => { map[u.email.toLowerCase()] = u; });
      setUserMap(map);
    } catch (err) { console.error(err); }
  }, [isDemoMode, JSON.stringify(demoFilter)]);

  const selectClient = (client) => {
    setSelectedClient(client);
    setSelectedUserEmail(null);
    setCredentials([]);
    const emails = Array.isArray(client.shared_with) ? client.shared_with : [];
    setUserList(emails.map((email) => ({
      email,
      name: userMap[email.toLowerCase()]?.full_name || userMap[email.toLowerCase()]?.display_name || "",
      disabled: userMap[email.toLowerCase()]?.disabled || false,
    })));
  };

  const loadCredentials = useCallback(async () => {
    if (!selectedClient || !selectedUserEmail) return;
    setLoadingCreds(true);
    try {
      const list = await base44.entities.CredentialVault.filter(
        { client_id: selectedClient.id, owner_email: selectedUserEmail, ...demoFilter },
        "-created_date", 200
      );
      setCredentials(list);
    } catch (err) { console.error(err); }
    finally { setLoadingCreds(false); }
  }, [selectedClient, selectedUserEmail, JSON.stringify(demoFilter)]);

  useEffect(() => { if (selectedUserEmail) loadCredentials(); }, [selectedUserEmail]);

  // === Busca/filtro de credenciais ===
  const filteredCredentials = useMemo(() => {
    return credentials.filter((c) => {
      if (filterCategory && c.category !== filterCategory) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matches = (c.title || "").toLowerCase().includes(q) || (c.username || "").toLowerCase().includes(q) || (c.url || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [credentials, searchQuery, filterCategory]);

  const addUserToClient = async (email, name, invite) => {
    if (!selectedClient) return;
    setSavingUser(true);
    try {
      const current = Array.isArray(selectedClient.shared_with) ? selectedClient.shared_with : [];
      if (current.map((e) => e.toLowerCase()).includes(email.toLowerCase())) {
        toast({ title: "Usuário já compartilhado", variant: "destructive" });
        return;
      }
      const newShared = [...current, email];
      if (invite) {
        try { await base44.users.inviteUser(email, "user"); }
        catch (err) { console.error("invite:", err); /* pode já existir */ }
        // Garante que o convidado consiga concluir o cadastro (convite válido + link direto)
        try {
          await base44.entities.InvitedEmail.create({ email: email.toLowerCase(), role: "user", client_id: selectedClient.id, used: false });
          await base44.functions.invoke("sendInviteEmail", {
            email: email.trim(),
            role: "user",
            clientName: selectedClient.name,
            appUrl: window.location.origin,
          });
        } catch (_) { /* best-effort: o compartilhamento segue normalmente */ }
      }
      await base44.entities.Client.update(selectedClient.id, { shared_with: newShared });
      const updatedClient = { ...selectedClient, shared_with: newShared };
      setSelectedClient(updatedClient);
      setUserList((prev) => [...prev, { email, name: name || userMap[email.toLowerCase()]?.full_name || "", disabled: false }]);
      // Atualiza lista de clients local
      setClients((prev) => prev.map((c) => c.id === updatedClient.id ? updatedClient : c));
      toast({ title: invite ? "Usuário convidado e compartilhado" : "Usuário adicionado", description: email });
    } catch (err) {
      toast({ title: "Erro ao adicionar usuário", description: err.message, variant: "destructive" });
      throw err;
    } finally { setSavingUser(false); }
  };

  const removeUserFromClient = async (email) => {
    if (!selectedClient) return;
    if (!confirm(`Remover ${email} desta empresa? As credenciais dele no cofre não serão excluídas.`)) return;
    try {
      const current = Array.isArray(selectedClient.shared_with) ? selectedClient.shared_with : [];
      const newShared = current.filter((e) => e.toLowerCase() !== email.toLowerCase());
      await base44.entities.Client.update(selectedClient.id, { shared_with: newShared });
      const updatedClient = { ...selectedClient, shared_with: newShared };
      setSelectedClient(updatedClient);
      setUserList((prev) => prev.filter((u) => u.email.toLowerCase() !== email.toLowerCase()));
      if (selectedUserEmail?.toLowerCase() === email.toLowerCase()) {
        setSelectedUserEmail(null);
        setCredentials([]);
      }
      setClients((prev) => prev.map((c) => c.id === updatedClient.id ? updatedClient : c));
      toast({ title: "Usuário removido do compartilhamento" });
    } catch (err) {
      toast({ title: "Erro ao remover usuário", description: err.message, variant: "destructive" });
    }
  };

  const openCreate = () => { setEditing(null); setForm(emptyForm); setFormOpen(true); };

  const openEdit = (cred) => {
    setEditing(cred);
    setForm({
      title: cred.title || "", category: cred.category || "outro", username: cred.username || "",
      password: "", url: cred.url || "", notes: cred.notes || "",
      expires_at: cred.expires_at || "", rotation_days: cred.rotation_days || 0, replicate: false
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        const updatePayload = { ...form };
        // Não envia senha vazia (não alterar)
        if (!updatePayload.password) delete updatePayload.password;
        const res = await base44.functions.invoke("manageVaultCredential", {
          action: "update", credential_id: editing.id, credential: updatePayload
        });
        if (res.data?.error) throw new Error(res.data.error);
        toast({ title: "Credencial atualizada" });
      } else {
        const replicateTo = form.replicate
          ? userList.filter((u) => u.email !== selectedUserEmail).map((u) => u.email)
          : [];
        const res = await base44.functions.invoke("manageVaultCredential", {
          action: "create",
          credential: {
            owner_email: selectedUserEmail, title: form.title, category: form.category,
            username: form.username, password: form.password, url: form.url, notes: form.notes,
            client_id: selectedClient.id, client_name: selectedClient.name,
            expires_at: form.expires_at, rotation_days: Number(form.rotation_days) || 0,
            is_admin_created: true, is_demo: isDemoMode
          },
          replicate_to_emails: replicateTo
        });
        if (res.data?.error) throw new Error(res.data.error);
        const replicated = res.data?.replicated || [];
        toast({
          title: "Credencial criada",
          description: replicated.length ? `Replicada para ${replicated.length} usuário(s).` : undefined
        });
      }
      setFormOpen(false);
      loadCredentials();
    } catch (err) {
      toast({ title: "Erro ao salvar", description: err.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const handleDelete = async (credId) => {
    if (!confirm("Excluir esta credencial permanentemente?")) return;
    try {
      const res = await base44.functions.invoke("manageVaultCredential", { action: "delete", credential_id: credId });
      if (res.data?.error) throw new Error(res.data.error);
      toast({ title: "Credencial excluída" });
      loadCredentials();
    } catch (err) {
      toast({ title: "Erro ao excluir", description: err.message, variant: "destructive" });
    }
  };

  const handleExport = async (exportPassword) => {
    if (!exportPassword || exportPassword.length < 8) {
      toast({ title: "Senha de exportação muito curta", description: "Use no mínimo 8 caracteres.", variant: "destructive" });
      return;
    }
    setGeneratingExport(true);
    try {
      // Busca todas as credenciais do usuário selecionado e descripta cada uma
      const decryptedCreds = [];
      for (const cred of credentials) {
        const res = await base44.functions.invoke("manageVaultCredential", { action: "reveal", credential_id: cred.id });
        decryptedCreds.push({
          title: cred.title, category: cred.category, username: cred.username,
          password: res.data?.password || "", url: cred.url, notes: cred.notes,
          expires_at: cred.expires_at
        });
      }
      const encrypted = await encryptExport(decryptedCreds, exportPassword);
      const blob = new Blob([encrypted], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cofre-${selectedClient?.name?.replace(/\s+/g, "-").toLowerCase() || "export"}-${selectedUserEmail.split("@")[0]}-${new Date().toISOString().slice(0, 10)}.enc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportOpen(false);
      toast({ title: "Exportação criptografada gerada!", description: "Guarde a senha usada — sem ela o arquivo é indecifrável." });
    } catch (err) {
      toast({ title: "Erro ao exportar", description: err.message, variant: "destructive" });
    } finally { setGeneratingExport(false); }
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
        <VaultGate open={true} onUnlocked={() => setUnlocked(true)} onClose={() => navigate(homePath)} onChangePassword={() => setChangePasswordOpen(true)} />
        <ChangeVaultPasswordDialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
      </>
    );
  }

  const strength = passwordStrength(form.password);
  const selectedUserObj = userList.find((u) => u.email === selectedUserEmail);

  return (
    <div data-tour="vault-admin-page">
      {isDemoMode && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 mb-4 flex items-start gap-3">
          <KeyRound className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-amber-700">Modo demonstração — Cofre destravado</p>
            <p className="text-amber-600/80 mt-0.5">O cofre está aberto automaticamente para demonstração. As credenciais de exemplo não podem ser reveladas, mas você pode navegar pela interface de gerenciamento.</p>
          </div>
        </div>
      )}
      <div data-tour="vault-admin-actions" className="mb-4 flex justify-end items-center gap-2 flex-wrap">
        <span className="text-xs text-foreground/40 flex items-center gap-1"><Lock className="w-3 h-3" /> Auto-bloqueio: 5 min</span>
        {!isDemoMode && (
          <Button variant="outline" onClick={() => setUnlocked(false)} size="sm">
            <Lock className="w-4 h-4 mr-1.5" /> Bloquear agora
          </Button>
        )}
        {!isDemoMode && (
          <Button variant="outline" onClick={() => setChangePasswordOpen(true)} size="sm">
            <KeyRound className="w-4 h-4 mr-1.5" /> Alterar senha do cofre
          </Button>
        )}
      </div>
      <div data-tour="vault-admin-header" className="mb-6">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// COFRE ADMIN</div>
        <h1 className="text-2xl font-heading font-bold text-foreground flex items-center gap-2">
          <KeyRound className="w-6 h-6 text-primary" /> Gerenciar Cofre de Senhas
        </h1>
        <p className="text-sm text-foreground/60 mt-1">Selecione uma empresa, depois o usuário, para gerenciar as credenciais que aparecerão no cofre dele.</p>
      </div>

      {loading ? (
        <div className="text-center py-12 text-foreground/50 flex items-center justify-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Carregando empresas...</div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-4">
          {/* Step 1: Companies */}
          <div data-tour="vault-admin-companies" className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 mb-3">
              <Building2 className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-heading font-bold text-foreground">1. Empresa</h2>
            </div>
            <div className="space-y-1 max-h-96 overflow-y-auto">
              {clients.length === 0 ? <p className="text-xs text-foreground/50 py-4 text-center">Nenhuma empresa.</p> : clients.map((c) => (
                <button key={c.id} onClick={() => selectClient(c)} className={`w-full text-left rounded-lg border p-2.5 text-sm transition-colors ${selectedClient?.id === c.id ? "border-primary bg-primary/5 text-foreground" : "border-border hover:bg-secondary text-foreground/70"}`}>
                  {c.name || c.company || "Sem nome"}
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Users */}
          <div data-tour="vault-admin-users" className="bg-card rounded-xl border border-border p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                <h2 className="text-sm font-heading font-bold text-foreground">2. Usuário</h2>
              </div>
              {selectedClient && (
                <Button onClick={() => setUserDialogOpen(true)} size="sm" variant="outline">
                  <UserPlus className="w-3.5 h-3.5 mr-1" /> Adicionar
                </Button>
              )}
            </div>
            {!selectedClient ? <p className="text-xs text-foreground/50 py-4 text-center">Selecione uma empresa primeiro.</p>
            : userList.length === 0 ? (
              <div className="text-center py-4">
                <p className="text-xs text-foreground/50 mb-2">Nenhum usuário compartilhado.</p>
                <Button onClick={() => setUserDialogOpen(true)} size="sm" variant="outline">
                  <UserPlus className="w-3.5 h-3.5 mr-1" /> Adicionar usuário
                </Button>
              </div>
            ) : (
              <div className="space-y-1 max-h-96 overflow-y-auto">
                {userList.map((u) => (
                  <div key={u.email} className={`group relative rounded-lg border p-2.5 transition-colors ${selectedUserEmail === u.email ? "border-primary bg-primary/5" : "border-border hover:bg-secondary"}`}>
                    <button onClick={() => setSelectedUserEmail(u.email)} className="w-full text-left pr-7">
                      <div className="text-sm font-medium text-foreground truncate">{u.name || u.email}</div>
                      {u.name && <div className="text-xs text-foreground/40 truncate">{u.email}</div>}
                      {u.disabled && <div className="text-xs text-destructive">Conta bloqueada</div>}
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); removeUserFromClient(u.email); }}
                      className="absolute top-1/2 right-2 -translate-y-1/2 p-1 rounded-md hover:bg-destructive/10 text-foreground/30 hover:text-destructive transition-colors"
                      title="Remover compartilhamento"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Step 3: Credentials */}
          <div data-tour="vault-admin-credentials" className="bg-card rounded-xl border border-border p-4 lg:col-span-1">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2"><KeyRound className="w-4 h-4 text-primary" /><h2 className="text-sm font-heading font-bold text-foreground">3. Credenciais</h2></div>
              {selectedUserEmail && (
                <div className="flex gap-1">
                  <Button onClick={() => setExportOpen(true)} size="sm" variant="ghost" title="Exportar criptografado"><Download className="w-3.5 h-3.5" /></Button>
                  <Button onClick={openCreate} size="sm"><Plus className="w-3.5 h-3.5 mr-1" /> Nova</Button>
                </div>
              )}
            </div>

            {/* Busca + filtro */}
            {selectedUserEmail && credentials.length > 0 && (
              <div className="mb-3 space-y-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground/30" />
                  <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Buscar..." className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-input bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary" />
                </div>
                <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className="w-full text-xs rounded-md border border-input bg-background px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary">
                  <option value="">Todas as categorias</option>
                  {CATEGORY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
            )}

            {!selectedUserEmail ? <p className="text-xs text-foreground/50 py-4 text-center">Selecione um usuário.</p>
            : loadingCreds ? <div className="text-center py-4 text-foreground/50 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Carregando...</div>
            : filteredCredentials.length === 0 ? <p className="text-xs text-foreground/50 py-4 text-center">{credentials.length === 0 ? "Nenhuma credencial para este usuário." : "Nenhuma credencial corresponde ao filtro."}</p>
            : (
              <div className="space-y-2 max-h-[28rem] overflow-y-auto">
                {filteredCredentials.map((cred) => (
                  <div key={cred.id} className="relative group">
                    <VaultCard credential={cred} onEdit={openEdit} onDelete={handleDelete} />
                    <button onClick={() => setHistoryTarget(cred)} className="absolute top-2 right-20 p-1 rounded-md bg-background/90 backdrop-blur border border-border hover:bg-secondary transition-colors opacity-0 group-hover:opacity-100" title="Histórico de visualizações">
                      <History className="w-3 h-3 text-foreground/50" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Breadcrumb */}
      {selectedUserEmail && (
        <div className="mt-4 flex items-center gap-1.5 text-xs text-foreground/50 flex-wrap">
          <span>{selectedClient?.name}</span>
          <ChevronRight className="w-3 h-3" />
          <span>{selectedUserObj?.name || selectedUserEmail}</span>
          <ChevronRight className="w-3 h-3" />
          <span className="text-primary font-medium">{filteredCredentials.length} de {credentials.length} credencial(is)</span>
        </div>
      )}

      {/* Add/Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={(v) => !v && setFormOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Plus className="w-4 h-4 text-primary" />{editing ? "Editar Credencial" : "Nova Credencial"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="p-3 rounded-lg bg-primary/5 text-xs text-foreground/60">
              Inserindo para: <strong className="text-foreground">{selectedUserObj?.name || selectedUserEmail}</strong> ({selectedClient?.name}). {editing ? "Deixe a senha em branco para não alterá-la." : "Esta credencial não poderá ser alterada pelo usuário."}
            </div>
            <div>
              <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">O que é esta senha? *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ex: Login do painel, site X, e-mail Y..." required />
            </div>
            <div>
              <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Categoria</Label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary">
                {CATEGORY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Usuário/Login *</Label>
                <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="login@exemplo.com" required />
              </div>
              <div>
                <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Senha {editing ? "(em branco = não alterar)" : "*"}</Label>
                <div className="relative">
                  <Input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" required={!editing} className="pr-10" />
                  <button type="button" onClick={() => setForm({ ...form, password: generateStrongPassword(16) })} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-secondary" title="Gerar senha forte">
                    <Wand2 className="w-4 h-4 text-primary" />
                  </button>
                </div>
                {form.password && (
                  <div className="mt-1.5">
                    <div className="flex gap-1">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <div key={i} className={`h-1 flex-1 rounded-full ${i <= strength ? STRENGTH_COLORS[strength] : "bg-secondary"}`} />
                      ))}
                    </div>
                    <span className="text-xs text-foreground/50">{STRENGTH_LABELS[strength]}</span>
                  </div>
                )}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">URL (opcional)</Label>
                <Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://..." />
              </div>
              <div>
                <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Expira em (opcional)</Label>
                <Input type="date" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} />
              </div>
            </div>
            <div>
              <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Observações (opcional)</Label>
              <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} placeholder="Notas adicionais..." className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary resize-none" />
            </div>
            {!editing && userList.length > 1 && (
              <label className="flex items-center gap-2 p-2.5 rounded-lg border border-border hover:bg-secondary cursor-pointer">
                <input type="checkbox" checked={form.replicate} onChange={(e) => setForm({ ...form, replicate: e.target.checked })} className="rounded" />
                <div className="text-xs">
                  <div className="font-semibold text-foreground">Replicar para todos os {userList.length} usuários desta empresa</div>
                  <div className="text-foreground/50">A mesma credencial será criada no cofre de cada usuário compartilhado.</div>
                </div>
              </label>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}{saving ? "Salvando..." : "Salvar"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Export Dialog */}
      <Dialog open={exportOpen} onOpenChange={(v) => !v && setExportOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-primary" /> Exportação Criptografada</DialogTitle>
          </DialogHeader>
          <ExportForm credentialCount={filteredCredentials.length} generating={generatingExport} onExport={handleExport} onClose={() => setExportOpen(false)} />
        </DialogContent>
      </Dialog>

      {/* History Dialog */}
      <Dialog open={!!historyTarget} onOpenChange={(v) => !v && setHistoryTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle className="flex items-center gap-2"><History className="w-4 h-4 text-primary" /> Histórico de Visualizações</DialogTitle></DialogHeader>
          {historyTarget && (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {Array.isArray(historyTarget.view_logs) && historyTarget.view_logs.length > 0 ? (
                [...historyTarget.view_logs].reverse().map((log, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 rounded-lg border border-border p-2 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground truncate">{log.user_name || log.user_email}</div>
                      <div className="text-xs text-foreground/50 truncate">{log.user_email}</div>
                    </div>
                    <div className="text-xs text-foreground/50 shrink-0">{new Date(log.viewed_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</div>
                  </div>
                ))
              ) : <div className="text-center py-6 text-sm text-foreground/50">Nenhuma visualização registrada.</div>}
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setHistoryTarget(null)}>Fechar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <VaultUserDialog
        open={userDialogOpen}
        onOpenChange={setUserDialogOpen}
        isDemoMode={isDemoMode}
        existingEmails={userList.map((u) => u.email)}
        onAdd={addUserToClient}
      />

      <ChangeVaultPasswordDialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
    </div>
  );
}

function ExportForm({ credentialCount, generating, onExport, onClose }) {
  const [pwd, setPwd] = useState("");
  const [confirm, setConfirm] = useState("");
  const valid = pwd.length >= 8 && pwd === confirm;
  return (
    <div className="space-y-3">
      <div className="p-3 rounded-lg bg-amber-500/10 text-xs text-amber-700">
        Serão exportadas <strong>{credentialCount}</strong> credenciais em um arquivo criptografado (AES-256).
        <strong> Guarde a senha usada — sem ela o arquivo é indecifrável.</strong>
      </div>
      <div>
        <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Senha de exportação *</Label>
        <Input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="Mínimo 8 caracteres" autoFocus />
      </div>
      <div>
        <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Confirmar senha *</Label>
        <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repita a senha" />
        {pwd && confirm && pwd !== confirm && <p className="text-xs text-destructive mt-1">As senhas não coincidem.</p>}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={generating}>Cancelar</Button>
        <Button onClick={() => onExport(pwd)} disabled={!valid || generating}>
          {generating ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Download className="w-4 h-4 mr-1" />}
          {generating ? "Gerando..." : "Exportar"}
        </Button>
      </DialogFooter>
    </div>
  );
}