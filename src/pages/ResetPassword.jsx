import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Loader2, AlertTriangle, Check, X } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { validatePassword, passwordStrength, PASSWORD_RULES } from "@/utils/passwordSecurity";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const resetToken = searchParams.get("token");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPwRules, setShowPwRules] = useState(false);

  const pwValidation = validatePassword(newPassword);
  const pwStrength = passwordStrength(newPassword);
  const STRENGTH_LABELS = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"];
  const STRENGTH_COLORS = ["bg-red-500", "bg-red-400", "bg-orange-400", "bg-blue-400", "bg-green-500"];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("As senhas não coincidem");
      return;
    }
    if (!pwValidation.valid) {
      setError("A senha não atende aos requisitos de segurança.");
      setShowPwRules(true);
      return;
    }
    setLoading(true);
    try {
      await base44.auth.resetPassword({ resetToken, newPassword });
      window.location.href = "/login";
    } catch (err) {
      setError(err.message || "Falha ao redefinir a senha");
    } finally {
      setLoading(false);
    }
  };

  if (!resetToken) {
    return (
      <AuthLayout
        icon={AlertTriangle}
        title="Link de redefinição inválido"
        subtitle="Este link de redefinição de senha está ausente ou é inválido"
        footer={
          <Link to="/forgot-password" className="text-primary font-medium hover:underline">
            Solicitar um novo link
          </Link>
        }
      >
        <p className="text-sm text-foreground text-center">
          O link que você usou parece estar incompleto. Solicite um novo e-mail de redefinição de senha.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={Lock}
      title="Nova senha"
      subtitle="Digite sua nova senha abaixo"
    >
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">Nova Senha</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              autoFocus
              placeholder="••••••••"
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setShowPwRules(true); }}
              onFocus={() => setShowPwRules(true)}
              className="pl-10 h-12"
              required
            />
          </div>
          {showPwRules && newPassword && (
            <div className="mt-2 space-y-1.5 rounded-lg border border-border bg-secondary/30 p-3">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                  <div className={`h-full transition-all duration-300 ${STRENGTH_COLORS[pwStrength]}`} style={{ width: `${(pwStrength / 4) * 100}%` }} />
                </div>
                <span className="text-xs font-medium text-foreground/60">{STRENGTH_LABELS[pwStrength]}</span>
              </div>
              {PASSWORD_RULES.map((rule, idx) => {
                const passed = rule.test(newPassword);
                return (
                  <div key={idx} className="flex items-center gap-1.5 text-xs">
                    {passed
                      ? <Check className="w-3 h-3 text-green-600" />
                      : <X className="w-3 h-3 text-foreground/30" />}
                    <span className={passed ? "text-green-600" : "text-foreground/50"}>{rule.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirmar Senha</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Redefinindo...
            </>
          ) : (
            "Redefinir senha"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}