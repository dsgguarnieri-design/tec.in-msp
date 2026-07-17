import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { KeyRound, Plus, Pencil, Trash2, Share2, History, Loader2, X, Users } from "lucide-react";
import VaultCard from "@/components/tecin/VaultCard";
import ShareVaultDialog from "@/components/tecin/ShareVaultDialog";

const CATEGORY_OPTIONS = [
  { value: "email", label: "E-mail" },
  { value: "servidor", label: "Servidor" },
  { value: "rede", label: "Rede" },
  { value: "nuvem", label: "Nuvem" },
  { value: "database", label: "Banco de Dados" },
  { value: "outro", label: "Outro" }
];

const emptyForm = {
  title: "",
  category: "outro",
  username: "",
  password: "",
  url: "",
  notes: ""
};

export default function VaultPanel({ client }) {
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [shareTarget, setShareTarget] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);

  const loadCredentials = async () => {
    setLoading(true);
    try {
      const list = await base44.entities.CredentialVault.filter({ client_id: client.id }, "-created_date", 200);
      setCredentials(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadCredentials(); }, [client.id]);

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
        client_id: client.id,
        client_name: client.name
      };
      if (editing) {
        await base44.entities.CredentialVault.update(editing.id, payload);
      } else {
        await base44.entities.CredentialVault.create({
          ...payload,
          created_by: client.email || "",
          shared_with: client.shared_with || [],
          view_logs: []
        });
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

  return (
    <div className="bg-card rounded-xl border border-border p-6 mb-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-primary" />
          <div>
            <div className="font-mono-tech text-xs text-primary tracking-widest">// COFRE</div>
            <h2 className="text-xl font-heading font-bold text-foreground">Senhas &amp; Acessos</h2>
          </div>
        </div>
        <Button onClick={openCreate} size="sm">
          <Plus className="w-4 h-4 mr-1" />
          Nova Credencial
        </Button>
      </div>

      {loading ? (
        <div className="text-center py-8 text-foreground/50 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
        </div>
      ) : credentials.length === 0 ? (
        <div className="text-center py-10">
          <KeyRound className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
          <p className="text-sm text-foreground/50">Nenhuma credencial cadastrada para esta empresa.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {credentials.map((cred) => (
            <div key={cred.id} className="relative group">
              <VaultCard credential={cred} />
              {/* Admin actions */}
              <div className="absolute top-2 right-2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => setShareTarget(cred)}
                  className="p-1.5 rounded-md bg-background/90 backdrop-blur border border-border hover:bg-secondary transition-colors"
                  title="Compartilhar"
                >
                  <Share2 className="w-3.5 h-3.5 text-primary" />
                </button>
                <button
                  onClick={() => setHistoryTarget(cred)}
                  className="p-1.5 rounded-md bg-background/90 backdrop-blur border border-border hover:bg-secondary transition-colors"
                  title="Histórico de visualizações"
                >
                  <History className="w-3.5 h-3.5 text-foreground/50" />
                </button>
                <button
                  onClick={() => openEdit(cred)}
                  className="p-1.5 rounded-md bg-background/90 backdrop-blur border border-border hover:bg-secondary transition-colors"
                  title="Editar"
                >
                  <Pencil className="w-3.5 h-3.5 text-foreground/50" />
                </button>
                <button
                  onClick={() => handleDelete(cred.id)}
                  className="p-1.5 rounded-md bg-background/90 backdrop-blur border border-border hover:bg-destructive/10 transition-colors"
                  title="Excluir"
                >
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </button>
              </div>
              {/* Shared badge */}
              {Array.isArray(cred.shared_with) && cred.shared_with.length > 0 && (
                <div className="absolute bottom-2 right-2 flex items-center gap-1 text-xs text-foreground/40 bg-background/80 backdrop-blur px-1.5 py-0.5 rounded">
                  <Users className="w-3 h-3" />
                  {cred.shared_with.length}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Form Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Editar Credencial" : "Nova Credencial"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Título *</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex: E-mail Administrativo"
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
                <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Usuário *</Label>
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

      {/* Share Dialog */}
      <ShareVaultDialog
        credential={shareTarget}
        open={!!shareTarget}
        onOpenChange={(v) => !v && setShareTarget(null)}
        onUpdated={loadCredentials}
      />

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
    </div>
  );
}