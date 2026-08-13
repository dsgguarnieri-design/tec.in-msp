import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { X, Loader2, Save } from "lucide-react";
import { toast } from "@/components/ui/use-toast";

export default function EditUserDialog({ user, open, onOpenChange, onUserUpdated }) {
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState("user");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setDisplayName(user.display_name || user.full_name || "");
      setRole(user.role || "user");
    }
  }, [user]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (user?.id?.startsWith("demo-")) {
        toast({ title: "Usuário atualizado", description: `${user.email} foi atualizado com sucesso (demonstração).` });
        onUserUpdated?.();
        onOpenChange(false);
        return;
      }
      const res = await base44.functions.invoke("updateUser", {
        userId: user.id,
        display_name: displayName,
        role,
      });
      if (res.data?.error) throw new Error(res.data.error);
      if (role !== user.role) {
        const repairResponse = await base44.functions.invoke("repairTicketAccess", {});
        if (!repairResponse.data?.success) {
          throw new Error(repairResponse.data?.error || "Não foi possível atualizar o acesso aos chamados.");
        }
      }
      toast({ title: "Usuário atualizado", description: `${user.email} foi atualizado com sucesso.` });
      onUserUpdated?.();
      onOpenChange(false);
    } catch (err) {
      toast({ title: "Erro ao atualizar", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4" onClick={() => onOpenChange(false)}>
      <div className="w-full max-w-md bg-card rounded-2xl border border-border shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div>
            <h3 className="text-lg font-heading font-bold text-foreground">Editar Usuário</h3>
            <p className="text-xs text-foreground/50 truncate">{user?.email}</p>
          </div>
          <button onClick={() => onOpenChange(false)} className="p-2 rounded-md hover:bg-secondary transition-colors">
            <X className="w-5 h-5 text-foreground/50" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Nome Completo</Label>
            <Input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Nome do usuário"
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
          <div className="flex items-center justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="h-10">
              Cancelar
            </Button>
            <Button type="submit" disabled={saving} className="h-10">
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}