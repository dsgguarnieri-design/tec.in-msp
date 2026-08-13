import React, { useState } from "react";
import { Eye, EyeOff, Copy, Check, ExternalLink, KeyRound, Pencil, Trash2, Shield, Clock, AlertTriangle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useIsDemoMode } from "@/contexts/DemoModeContext";
import { toast } from "@/components/ui/use-toast";

const CATEGORY_LABELS = {
  email: "E-mail",
  servidor: "Servidor",
  rede: "Rede",
  nuvem: "Nuvem",
  database: "Banco de Dados",
  outro: "Outro"
};

const CATEGORY_COLORS = {
  email: "bg-blue-100 text-blue-700",
  servidor: "bg-purple-100 text-purple-700",
  rede: "bg-amber-100 text-amber-700",
  nuvem: "bg-cyan-100 text-cyan-700",
  database: "bg-green-100 text-green-700",
  outro: "bg-secondary text-foreground/60"
};

function getExpirationState(expiresAt) {
  if (!expiresAt) return null;
  const expiry = new Date(expiresAt + "T23:59:59");
  if (isNaN(expiry.getTime())) return null;
  const now = Date.now();
  const diffDays = Math.ceil((expiry.getTime() - now) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: "Expirada", className: "bg-red-100 text-red-700", icon: AlertTriangle };
  if (diffDays <= 7) return { label: `Expira em ${diffDays}d`, className: "bg-amber-100 text-amber-700", icon: Clock };
  return null;
}

export default function VaultCard({ credential, onEdit, onDelete, showClient = false }) {
  const { user } = useAuth();
  const isDemoMode = useIsDemoMode();
  const [revealed, setRevealed] = useState(false);
  const [revealedPassword, setRevealedPassword] = useState(null);
  const [copiedField, setCopiedField] = useState(null);
  const [revealing, setRevealing] = useState(false);
  const clipboardTimer = React.useRef(null);

  const handleReveal = async () => {
    if (isDemoMode) { toast({ title: "Modo demo", description: "As credenciais de demonstração não podem ser reveladas." }); return; }
    if (revealed) { setRevealed(false); setRevealedPassword(null); return; }
    setRevealing(true);
    try {
      const res = await base44.functions.invoke("manageVaultCredential", { action: "reveal", credential_id: credential.id });
      if (res.data?.error) throw new Error(res.data.error);
      setRevealedPassword(res.data.password || credential.password);
      setRevealed(true);
    } catch (err) {
      setRevealedPassword(credential.password); // fallback legado
      setRevealed(true);
    } finally {
      setRevealing(false);
    }
  };

  const handleCopy = async (text, field) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      // Auto-limpeza da área de transferência após 30s
      if (clipboardTimer.current) clearTimeout(clipboardTimer.current);
      clipboardTimer.current = setTimeout(async () => {
        try {
          const current = await navigator.clipboard.readText().catch(() => "");
          if (current === text) await navigator.clipboard.writeText("");
        } catch { /* ignore */ }
        setCopiedField(null);
      }, 30000);
      if (field !== "pass") setTimeout(() => setCopiedField(null), 2000);
    } catch (err) {
      console.error(err);
    }
  };

  React.useEffect(() => () => { if (clipboardTimer.current) clearTimeout(clipboardTimer.current); }, []);

  const category = credential.category || "outro";
  const expiration = getExpirationState(credential.expires_at);

  return (
    <div className="rounded-lg border border-border bg-card p-4 hover:border-primary/30 transition-colors relative">
      <div className="absolute top-2 right-2 flex items-center gap-1">
        {credential.is_admin_created && (
          <div className="flex items-center gap-1 text-xs text-primary bg-primary/10 px-1.5 py-0.5 rounded">
            <Shield className="w-3 h-3" /> Admin
          </div>
        )}
        {expiration && (
          <div className={`flex items-center gap-1 text-xs px-1.5 py-0.5 rounded ${expiration.className}`} title={`Expira em ${credential.expires_at}`}>
            <expiration.icon className="w-3 h-3" /> {expiration.label}
          </div>
        )}
      </div>
      <div className="flex items-start justify-between gap-3 mb-3 pr-20">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-md bg-primary/10 shrink-0">
            <KeyRound className="w-4 h-4 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-foreground truncate">{credential.title}</div>
            {showClient && credential.client_name && (
              <div className="text-xs text-foreground/50 truncate">{credential.client_name}</div>
            )}
          </div>
        </div>
        {!credential.is_admin_created && !expiration && (
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${CATEGORY_COLORS[category] || CATEGORY_COLORS.outro}`}>
            {CATEGORY_LABELS[category] || "Outro"}
          </span>
        )}
      </div>

      <div className="space-y-2">
        {credential.username && (
          <div className="flex items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs text-foreground/50 w-16 shrink-0">Usuário</span>
              <span className="text-foreground font-mono-tech text-xs truncate">{credential.username}</span>
            </div>
            <button
              onClick={() => handleCopy(credential.username, "user")}
              className="p-1 rounded hover:bg-secondary transition-colors shrink-0"
              title="Copiar usuário"
            >
              {copiedField === "user" ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5 text-foreground/40" />}
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-foreground/50 w-16 shrink-0">Senha</span>
            <span className="text-foreground font-mono-tech text-xs truncate">
              {revealed ? (revealedPassword || "••••••••••••") : "••••••••••••"}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handleReveal}
              disabled={revealing}
              className="p-1 rounded hover:bg-secondary transition-colors"
              title={revealed ? "Ocultar" : "Visualizar"}
            >
              {revealing ? <div className="w-3.5 h-3.5 border-2 border-foreground/20 border-t-foreground/60 rounded-full animate-spin" /> : revealed ? <EyeOff className="w-3.5 h-3.5 text-foreground/40" /> : <Eye className="w-3.5 h-3.5 text-foreground/40" />}
            </button>
            {revealed && (
              <button
                onClick={() => handleCopy(revealedPassword, "pass")}
                className="p-1 rounded hover:bg-secondary transition-colors"
                title="Copiar senha (área de transferência limpa em 30s)"
              >
                {copiedField === "pass" ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5 text-foreground/40" />}
              </button>
            )}
          </div>
        </div>

        {credential.url && (
          <div className="flex items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs text-foreground/50 w-16 shrink-0">URL</span>
              <span className="text-foreground/70 text-xs truncate">{credential.url}</span>
            </div>
            {credential.url.startsWith("http") && (
              <a
                href={credential.url}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1 rounded hover:bg-secondary transition-colors shrink-0"
                title="Abrir"
              >
                <ExternalLink className="w-3.5 h-3.5 text-foreground/40" />
              </a>
            )}
          </div>
        )}

        {credential.notes && (
          <div className="pt-2 border-t border-border mt-2">
            <span className="text-xs text-foreground/50">Obs: </span>
            <span className="text-xs text-foreground/70">{credential.notes}</span>
          </div>
        )}
      </div>

      {(onEdit || onDelete) && (
        <div className="flex items-center gap-2 pt-2 mt-2 border-t border-border">
          {onEdit && (
            <button
              onClick={() => onEdit(credential)}
              className="inline-flex items-center gap-1 text-xs text-foreground/60 hover:text-primary transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" /> Editar
            </button>
          )}
          {onDelete && (
            <button
              onClick={() => onDelete(credential.id)}
              className="inline-flex items-center gap-1 text-xs text-foreground/60 hover:text-destructive transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" /> Excluir
            </button>
          )}
        </div>
      )}
    </div>
  );
}