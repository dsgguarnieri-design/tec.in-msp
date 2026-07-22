import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "@/components/ui/use-toast";

export default function ChangeVaultPasswordDialog({ open, onOpenChange }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const reset = () => {
    setCurrentPassword("");
    setLoginPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
  };

  const handleOpenChange = (nextOpen) => {
    if (!nextOpen && !loading) reset();
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    if (newPassword.length < 4) {
      setError("A nova senha deve ter pelo menos 4 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("A confirmação da nova senha não coincide.");
      return;
    }

    setLoading(true);
    try {
      const response = await base44.functions.invoke("manageVaultPassword", {
        action: "change",
        current_password: currentPassword,
        login_password: loginPassword,
        password: newPassword
      });
      if (response.data?.error) {
        setError(response.data.error);
        return;
      }
      toast({ title: "Senha alterada!", description: "A nova senha do cofre já está ativa." });
      reset();
      onOpenChange(false);
    } catch (err) {
      setError(err.response?.data?.error || err.message || "Não foi possível alterar a senha do cofre.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-primary" />
            Alterar senha do cofre
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg bg-primary/5 p-3 text-xs text-foreground/60">
            <p className="flex items-center gap-1 font-semibold text-primary mb-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Confirmação de segurança
            </p>
            A senha de login confirma sua identidade. A nova senha do cofre deve ser diferente dela.
          </div>
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Senha atual do cofre *</Label>
            <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" required />
          </div>
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Senha atual de login *</Label>
            <Input type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} autoComplete="current-password" required />
          </div>
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Nova senha do cofre *</Label>
            <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" minLength={4} required />
          </div>
          <div>
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Confirmar nova senha *</Label>
            <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" minLength={4} required />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={loading}>Cancelar</Button>
            <Button type="submit" disabled={loading || !currentPassword || !loginPassword || !newPassword || !confirmPassword}>
              {loading ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <KeyRound className="w-4 h-4 mr-1" />}
              {loading ? "Alterando..." : "Alterar senha"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
