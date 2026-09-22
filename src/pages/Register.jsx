import React, { useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Mail, Lock, Loader2, Info } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import AuthLayout from "@/components/AuthLayout";
import { toast } from "@/components/ui/use-toast";
import { validatePassword, passwordStrength, PASSWORD_RULES } from "@/utils/passwordSecurity";
import { X, Check } from "lucide-react";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOtp, setShowOtp] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [inviteChecking, setInviteChecking] = useState(false);
  const [showPwRules, setShowPwRules] = useState(false);

  const pwValidation = validatePassword(password);
  const pwStrength = passwordStrength(password);
  const STRENGTH_LABELS = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"];
  const STRENGTH_COLORS = ["bg-red-500", "bg-red-400", "bg-orange-400", "bg-blue-400", "bg-green-500"];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("As senhas não coincidem");
      toast({ title: "Erro", description: "As senhas não coincidem", variant: "destructive" });
      return;
    }
    if (!pwValidation.valid) {
      setError("A senha não atende a todos os requisitos de segurança listados abaixo.");
      setShowPwRules(true);
      toast({
        title: "Senha incompleta",
        description: "A senha precisa de 8+ caracteres, maiúscula, minúscula, número e caractere especial.",
        variant: "destructive",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setLoading(true);
    setInviteChecking(true);

    try {
      const inviteRes = await base44.functions.invoke("checkInviteEligibility", { email: email.trim().toLowerCase() });
      if (inviteRes.data?.eligible === false) {
        setError("Este e-mail não possui convite ativo. Solicite acesso ao administrador.");
        return;
      }

      await base44.auth.register({ email: email.trim(), password });
      setShowOtp(true);
    } catch (err) {
      const apiError = err?.response?.data?.error || err?.response?.data?.message || err?.message || "Falha no cadastro. Verifique os dados e tente novamente.";
      setError(apiError);
    } finally {
      setLoading(false);
      setInviteChecking(false);
    }
  };

  const handleVerify = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await base44.auth.verifyOtp({ email, otpCode });
      if (result?.access_token) {
        base44.auth.setToken(result.access_token);
      }
      // Aplica o role definido no convite (ex: gestor) agora que o usuário existe
      try {
        await base44.functions.invoke('applyInvitedRole', { email: email.trim().toLowerCase() });
      } catch (_) { /* não bloqueia o login se falhar */ }
      sessionStorage.setItem("tecin:confirmed-signup", JSON.stringify({ email: email.trim().toLowerCase(), confirmedAt: Date.now() }));
      window.location.href = "/intranet";
    } catch (err) {
      setError(err.message || "Código de verificação inválido");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    try {
      await base44.auth.resendOtp(email);
      toast({
        title: "Código enviado",
        description: "Verifique seu e-mail para o novo código.",
      });
    } catch (err) {
      setError(err.message || "Falha ao reenviar o código");
    }
  };

  if (showOtp) {
    return (
      <AuthLayout
        icon={Mail}
        title="Verifique seu e-mail"
        subtitle={`Enviamos um código para ${email}`}
      >
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        <div className="flex justify-center mb-6">
          <InputOTP
            maxLength={6}
            value={otpCode}
            onChange={setOtpCode}
            autoFocus
            autoComplete="one-time-code"
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button
          className="w-full h-12 font-medium"
          onClick={handleVerify}
          disabled={loading || otpCode.length < 6}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Verificando...
            </>
          ) : (
            "Verificar"
          )}
        </Button>
        <p className="text-center text-sm text-muted-foreground mt-4">
          Não recebeu o código?{" "}
          <button onClick={handleResend} className="text-primary font-medium hover:underline">
            Reenviar
          </button>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      title="Crie sua conta"
      subtitle="Cadastre-se para começar"
      footer={
        <>
          Já tem uma conta?{" "}
          <Link to="/login" className="text-primary font-medium hover:underline">
            Entrar
          </Link>
        </>
      }
    >
{error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}

      <div className="mb-4 p-3 rounded-lg bg-primary/5 border border-primary/20 text-foreground/80 text-xs flex items-start gap-2">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <span>Utilize o mesmo e-mail que recebeu o convite para acesso à plataforma.</span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">E-mail</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="voce@empresa.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Senha</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setShowPwRules(true); }}
              onFocus={() => setShowPwRules(true)}
              className="pl-10 h-12"
              required
            />
          </div>
          {showPwRules && password && (
            <div className="mt-2 space-y-1.5 rounded-lg border border-border bg-secondary/30 p-3">
              <div className="flex items-center gap-1.5 mb-1.5">
                <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                  <div className={`h-full transition-all duration-300 ${STRENGTH_COLORS[pwStrength]}`} style={{ width: `${(pwStrength / 4) * 100}%` }} />
                </div>
                <span className="text-xs font-medium text-foreground/60">{STRENGTH_LABELS[pwStrength]}</span>
              </div>
              {PASSWORD_RULES.map((rule, idx) => {
                const passed = rule.test(password);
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
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading || inviteChecking}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              {inviteChecking ? "Verificando convite..." : "Criando conta..."}
            </>
          ) : (
            "Criar conta"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}