import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Loader2, Mail } from "lucide-react";

export default function VaultUserDialog({ open, onOpenChange, isDemoMode, existingEmails = [], onAdd }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [invite, setInvite] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) { setEmail(""); setName(""); setInvite(!isDemoMode); }
  }, [open, isDemoMode]);

  const alreadyShared = existingEmails.map((e) => e.toLowerCase()).includes(email.trim().toLowerCase());
  const valid = email.trim().length > 3 && email.includes("@") && !alreadyShared;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    try {
      await onAdd(email.trim(), name.trim(), isDemoMode ? false : invite);
      onOpenChange(false);
    } catch (err) {
      // erro tratado pelo parent
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-primary" />
            {isDemoMode ? "Adicionar usuário demo" : "Adicionar usuário"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          {isDemoMode && (
            <div className="p-2.5 rounded-lg bg-amber-500/10 text-xs text-amber-700">
              No modo demo, o usuário é apenas um e-mail adicionado à lista de compartilhamento — não recebe convite real nem acessa o painel.
            </div>
          )}
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">E-mail *</Label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="usuario@exemplo.com" type="email" autoFocus />
            {alreadyShared && <p className="text-xs text-destructive mt-1">Este e-mail já está compartilhado.</p>}
          </div>
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Nome (opcional)</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome para exibição" />
          </div>
          {!isDemoMode && (
            <label className="flex items-center gap-2 p-2.5 rounded-lg border border-border hover:bg-secondary cursor-pointer">
              <input type="checkbox" checked={invite} onChange={(e) => setInvite(e.target.checked)} className="rounded" />
              <div className="text-xs">
                <div className="font-semibold text-foreground flex items-center gap-1">
                  <Mail className="w-3 h-3" /> Enviar convite por e-mail
                </div>
                <div className="text-foreground/50">O usuário receberá um link para definir senha e acessar o painel.</div>
              </div>
            </label>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
            <Button type="submit" disabled={!valid || saving}>
              {saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
              {saving ? "Adicionando..." : "Adicionar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}