import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { KeyRound, Loader2, Lock, Shield } from "lucide-react";

export default function VaultGate({ open, onUnlocked, onClose }) {
  const [mode, setMode] = useState(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setMode(null);
      setPassword("");
      setConfirmPassword("");
      setError("");
      checkStatus();
    }
  }, [open]);

  const checkStatus = async () => {
    try {
      const res = await base44.functions.invoke("manageVaultPassword", { action: "check" });
      setMode(res.data.has_password ? "verify" : "setup");
    } catch (err) {
      setError("Erro ao verificar status do cofre.");
      setMode("setup");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (mode === "setup") {
      if (password.length < 4) { setError("A senha deve ter pelo menos 4 caracteres."); return; }
      if (password !== confirmPassword) { setError("As senhas não coincidem."); return; }
    }
    setLoading(true);
    try {
      const action = mode === "setup" ? "setup" : "verify";
      const res = await base44.functions.invoke("manageVaultPassword", { action, password });
      if (res.data.not_setup) {
        setMode("setup");
        setLoading(false);
        return;
      }
      if (res.data.error) {
        setError(res.data.error);
        setLoading(false);
        return;
      }
      if (mode === "setup" && res.data.success) {
        onUnlocked();
      } else if (mode === "verify" && res.data.valid) {
        onUnlocked();
      } else if (mode === "verify" && !res.data.valid) {
        setError("Senha incorreta.");
      }
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao processar.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-primary" />
            {mode === "setup" ? "Configurar Senha do Cofre" : "Acessar Meu Cofre"}
          </DialogTitle>
        </DialogHeader>
        {mode === null ? (
          <div className="py-8 text-center text-foreground/50 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Verificando...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "setup" && (
              <div className="p-3 rounded-lg bg-primary/5 text-xs text-foreground/70 space-y-1">
                <p className="font-semibold text-primary flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5" /> Primeiro acesso
                </p>
                <p>Defina uma senha de descriptografia para o seu cofre. Esta senha <strong>não pode ser a mesma</strong> do seu login do painel.</p>
                <p className="text-foreground/50">Você precisará digitá-la toda vez que acessar o cofre.</p>
              </div>
            )}
            <div>
              <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">
                {mode === "setup" ? "Nova senha de cofre" : "Senha de cofre"}
              </Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoFocus
              />
            </div>
            {mode === "setup" && (
              <div>
                <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Confirmar senha</Label>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            )}
            {error && <div className="text-sm text-destructive">{error}</div>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
              <Button type="submit" disabled={loading || !password}>
                {loading ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <KeyRound className="w-4 h-4 mr-1" />}
                {mode === "setup" ? "Definir Senha" : "Desbloquear"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}