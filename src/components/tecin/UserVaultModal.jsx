import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Loader2, KeyRound, KeyRound as Lock } from "lucide-react";
import VaultGate from "@/components/tecin/VaultGate";
import VaultCard from "@/components/tecin/VaultCard";
import ChangeVaultPasswordDialog from "@/components/tecin/ChangeVaultPasswordDialog";

const CATEGORY_OPTIONS = [
  { value: "email", label: "E-mail" },
  { value: "servidor", label: "Servidor" },
  { value: "rede", label: "Rede" },
  { value: "nuvem", label: "Nuvem" },
  { value: "database", label: "Banco de Dados" },
  { value: "outro", label: "Outro" }
];

const emptyForm = { title: "", category: "outro", username: "", password: "", url: "", notes: "" };

export default function UserVaultModal({ open, onClose }) {
  const { user } = useAuth();
  const [unlocked, setUnlocked] = useState(false);
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  const loadCredentials = async () => {
    setLoading(true);
    try {
      const list = await base44.entities.CredentialVault.filter({ owner_email: user.email }, "-created_date", 200);
      setCredentials(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (unlocked) loadCredentials();
  }, [unlocked]);

  const handleClose = () => {
    setUnlocked(false);
    setFormOpen(false);
    setChangePasswordOpen(false);
    setCredentials([]);
    onClose();
  };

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
        owner_email: user.email,
        is_admin_created: false,
        created_by_email: user.email
      };
      if (editing) {
        await base44.entities.CredentialVault.update(editing.id, payload);
      } else {
        await base44.entities.CredentialVault.create(payload);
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
    if (!confirm("Excluir esta credencial?")) return;
    await base44.entities.CredentialVault.delete(credId);
    loadCredentials();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col" data-tour="vault-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-primary" />
            Meu Cofre de Senhas
          </DialogTitle>
        </DialogHeader>

        {!unlocked ? (
          <VaultGate
            open={true}
            embedded
            onUnlocked={() => setUnlocked(true)}
            onClose={handleClose}
            onChangePassword={() => setChangePasswordOpen(true)}
          />
        ) : (
          <div className="flex flex-col flex-1 overflow-hidden">
            {/* Toolbar */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-border" data-tour="vault-toolbar">
              <p className="text-xs text-foreground/50">
                {credentials.length} credencial(is) no seu cofre
              </p>
              <div className="flex items-center gap-2">
                <Button onClick={() => setChangePasswordOpen(true)} size="sm" variant="outline">
                  <KeyRound className="w-4 h-4 mr-1" /> Alterar senha do cofre
                </Button>
                <Button onClick={openCreate} size="sm">
                  <Plus className="w-4 h-4 mr-1" /> Nova Senha
                </Button>
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto pt-3" data-tour="vault-list">
              {loading ? (
                <div className="text-center py-8 text-foreground/50 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
                </div>
              ) : credentials.length === 0 ? (
                <div className="text-center py-12">
                  <KeyRound className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
                  <p className="text-sm text-foreground/50 mb-3">Seu cofre está vazio.</p>
                  <Button onClick={openCreate} size="sm" variant="outline">
                    <Plus className="w-4 h-4 mr-1" /> Adicionar primeira senha
                  </Button>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {credentials.map((cred) => (
                    <VaultCard
                      key={cred.id}
                      credential={cred}
                      onEdit={cred.is_admin_created ? null : openEdit}
                      onDelete={cred.is_admin_created ? null : handleDelete}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Info banner */}
            <div className="pt-3 border-t border-border">
              <p className="text-xs text-foreground/40 flex items-center gap-1">
                <Lock className="w-3 h-3" />
                Credenciais marcadas como "Admin" foram inseridas pela TEC.IN e não podem ser alteradas.
              </p>
            </div>
          </div>
        )}

        {/* Add/Edit Form */}
        <Dialog open={formOpen} onOpenChange={(v) => !v && setFormOpen(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-primary" />
                {editing ? "Editar Senha" : "Nova Senha"}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-3">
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

        <ChangeVaultPasswordDialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
      </DialogContent>
    </Dialog>
  );
}
