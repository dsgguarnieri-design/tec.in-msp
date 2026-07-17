import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Share2, Loader2, Check, Mail } from "lucide-react";

export default function ShareVaultDialog({ credential, open, onOpenChange, onUpdated }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState([]);

  useEffect(() => {
    if (!open || !credential) return;
    setSelected(Array.isArray(credential.shared_with) ? [...credential.shared_with] : []);
    loadUsers();
  }, [open, credential]);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("listUsers", {});
      // Exclui admins — não precisam ser compartilhados (já têm acesso total)
      const list = (res.data?.users || []).filter((u) => u.role !== "admin");
      setUsers(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const toggleUser = (email) => {
    setSelected((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await base44.entities.CredentialVault.update(credential.id, {
        shared_with: selected
      });
      onUpdated();
      onOpenChange(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-primary" />
            Compartilhar Credencial
          </DialogTitle>
        </DialogHeader>
        {credential && (
          <>
            <p className="text-sm text-foreground/60">
              Selecione quais usuários poderão visualizar a credencial <strong className="text-foreground">{credential.title}</strong>. O compartilhamento é individual (uma a uma).
            </p>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {loading ? (
                <div className="text-center py-6 text-foreground/50 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Carregando usuários...
                </div>
              ) : users.length === 0 ? (
                <div className="text-center py-6 text-sm text-foreground/50">
                  Nenhum usuário (gestor/comum) disponível para compartilhar.
                </div>
              ) : (
                users.map((u) => {
                  const isSelected = selected.includes(u.email);
                  return (
                    <button
                      key={u.id}
                      onClick={() => toggleUser(u.email)}
                      className={`w-full flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                        isSelected ? "border-primary bg-primary/5" : "border-border hover:bg-secondary"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Mail className="w-4 h-4 text-foreground/40 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-foreground truncate">
                            {u.display_name || u.full_name || u.email}
                          </div>
                          <div className="text-xs text-foreground/50 truncate">{u.email}</div>
                          <div className="text-xs text-foreground/40 capitalize">
                            {u.role === "gestor" ? "Gestor" : "Usuário"}
                          </div>
                        </div>
                      </div>
                      <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        isSelected ? "bg-primary border-primary" : "border-border"
                      }`}>
                        {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
            {saving ? "Salvando..." : "Salvar Compartilhamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}