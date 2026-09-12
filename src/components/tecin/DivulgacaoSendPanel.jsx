import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Send, Loader2, Plus, X, CheckCircle2, AlertCircle } from "lucide-react";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function DivulgacaoSendPanel({ clients, role, canWrite, onPreviewChange }) {
  const { toast } = useToast();
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [recipients, setRecipients] = useState([]);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [results, setResults] = useState(null);

  const isGestor = role === "gestor";
  const appUrl = "https://tecinmsp.com.br";

  const notifyPreview = (name, company) => onPreviewChange?.({ name, company });

  const handleClientSelect = (e) => {
    const clientId = e.target.value;
    if (!clientId) {
      setCompanyName("");
      notifyPreview(recipientName, "");
      return;
    }
    const client = clients.find((c) => c.id === clientId);
    if (client) {
      const name = client.company || client.name || "";
      setCompanyName(name);
      if (client.email) setRecipientEmail(client.email);
      const nextRecipientName = client.name || recipientName;
      if (client.name) setRecipientName(client.name);
      notifyPreview(nextRecipientName, name);
    }
  };

  const addRecipient = () => {
    const parts = recipientEmail
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const added = [];
    const ignored = [];
    parts.forEach((email) => {
      if (!EMAIL_RE.test(email)) {
        ignored.push(email);
        return;
      }
      if (recipients.some((r) => r.email.toLowerCase() === email.toLowerCase())) {
        ignored.push(`${email} (já na lista)`);
        return;
      }
      added.push({
        name: parts.length === 1 ? recipientName.trim() : "",
        email,
      });
    });

    if (added.length > 0) setRecipients([...recipients, ...added]);
    if (ignored.length > 0) {
      toast({ title: "E-mails ignorados", description: ignored.join(", "), variant: "destructive" });
    }
    setRecipientEmail("");
    setRecipientName("");
  };

  const removeRecipient = (email) => {
    setRecipients(recipients.filter((r) => r.email !== email));
  };

  const sendSingle = async () => {
    setSending(true);
    try {
      const res = await base44.functions.invoke("sendAnnouncementEmail", {
        to: recipientEmail,
        toName: recipientName,
        role,
        companyName: companyName || undefined,
        appUrl,
      });
      if (res.data?.success) {
        toast({ title: "E-mail enviado!", description: `Divulgação enviada para ${recipientEmail}.` });
        setRecipientName("");
        setRecipientEmail("");
        notifyPreview("", companyName);
      } else {
        toast({ title: "Erro ao enviar", description: res.data?.error || "Tente novamente.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const sendMass = async () => {
    setSending(true);
    setResults(null);
    setProgress({ current: 0, total: recipients.length });

    const succeeded = [];
    const failed = [];

    for (let i = 0; i < recipients.length; i++) {
      const r = recipients[i];
      try {
        const res = await base44.functions.invoke("sendAnnouncementEmail", {
          to: r.email,
          toName: r.name || r.email.split("@")[0],
          role,
          companyName: companyName || undefined,
          appUrl,
        });
        if (res.data && res.data.success === false) {
          failed.push({ email: r.email, error: res.data.error || "Falha no e-mail de divulgação" });
        } else {
          // Platform invites only accept "user"/"admin" — the tab role (gestor/usuario)
          // is stored in the invite record and applied on first login by applyInvitedRole
          await base44.users.inviteUser(r.email, "user");
          try {
            await base44.entities.InvitedEmail.create({
              email: r.email.toLowerCase(),
              role: isGestor ? "gestor" : "user",
              used: false,
            });
          } catch { /* já cadastrado — não bloqueia o fluxo */ }
          succeeded.push(r.email);
        }
      } catch (err) {
        failed.push({ email: r.email, error: err.message || "Erro ao convidar" });
      }
      setProgress({ current: i + 1, total: recipients.length });
    }

    setResults({ succeeded, failed });
    setSending(false);
    if (succeeded.length > 0) {
      setRecipients(recipients.filter((r) => !succeeded.includes(r.email)));
      toast({
        title: "Envio concluído",
        description: `${succeeded.length} de ${succeeded.length + failed.length} destinatários processados com sucesso.`,
      });
    }
  };

  const handleSend = () => {
    if (recipients.length > 0) sendMass();
    else sendSingle();
  };

  const inputClass = "w-full px-3 py-2 rounded-md border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60 disabled:cursor-not-allowed";

  return (
    <div className="bg-card rounded-xl border border-border p-6" data-tour="divulgacao-send-form">
      <div className="flex items-center gap-2 mb-4">
        <Send className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-heading font-bold text-foreground">Enviar E-mail</h3>
      </div>

      {!canWrite && (
        <div className="mb-4 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
          Você tem permissão apenas de visualização. Edição e envio estão bloqueados.
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Empresa (preenche automático)</label>
          <select
            onChange={handleClientSelect}
            defaultValue=""
            disabled={!canWrite || sending}
            className={inputClass}
          >
            <option value="">Selecione um cliente (opcional)</option>
            {clients.map(c => (
              <option key={c.id} value={c.id}>{c.company || c.name || "Sem nome"}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Nome do destinatário *</label>
          <input
            type="text"
            value={recipientName}
            onChange={(e) => { setRecipientName(e.target.value); notifyPreview(e.target.value, companyName); }}
            placeholder="Ex: João Silva"
            disabled={!canWrite || sending}
            className={inputClass}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground/70 mb-1.5">E-mail do destinatário *</label>
          <div className="flex gap-2">
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (canWrite && !sending) addRecipient();
                }
              }}
              placeholder="exemplo@empresa.com.br (Enter ou + para adicionar à lista)"
              disabled={!canWrite || sending}
              className={inputClass}
            />
            <Button
              type="button"
              variant="outline"
              onClick={addRecipient}
              disabled={!canWrite || sending || !recipientEmail.trim()}
              className="shrink-0 px-3"
              aria-label="Adicionar destinatário à lista de envio"
              title="Adicionar à lista de envio em massa"
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Nome da empresa (opcional)</label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => { setCompanyName(e.target.value); notifyPreview(recipientName, e.target.value); }}
            placeholder="Ex: Empresa XYZ Ltda"
            disabled={!canWrite || sending}
            className={inputClass}
          />
        </div>

        {recipients.length > 0 && (
          <div>
            <div className="text-xs font-semibold text-foreground/70 mb-1.5">
              Lista de envio em massa ({recipients.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {recipients.map((r) => (
                <span
                  key={r.email}
                  className="inline-flex items-center gap-1.5 bg-secondary rounded-full pl-3 pr-1.5 py-1 text-xs text-foreground"
                >
                  <span className="font-medium">{r.name || r.email}</span>
                  {r.name && <span className="text-foreground/50">{r.email}</span>}
                  <button
                    type="button"
                    onClick={() => !sending && removeRecipient(r.email)}
                    disabled={sending}
                    className="rounded-full p-0.5 hover:bg-destructive/15 text-foreground/50 hover:text-destructive disabled:opacity-40"
                    aria-label={`Remover ${r.email} da lista`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <p className="text-xs text-foreground/50 mt-1.5">
              O botão abaixo enviará a divulgação <strong>e o convite de acesso</strong> para todos os {recipients.length} destinatários da lista.
            </p>
          </div>
        )}

        <div className="bg-secondary/50 rounded-lg p-3">
          <p className="text-xs text-foreground/60 leading-relaxed">
            <strong className="text-foreground/80">Tipo de e-mail:</strong>{" "}
            {isGestor ? "Modelo Gestor" : "Modelo Usuário"}
          </p>
          <p className="text-xs text-foreground/60 leading-relaxed mt-1">
            {recipients.length > 0
              ? "Cada destinatário da lista receberá o e-mail de divulgação e em seguida o convite de acesso."
              : "O e-mail inclui link para o guia completo e instruções de acesso. Lembre-se de enviar o convite de acesso após este e-mail."}
          </p>
        </div>

        {sending && recipients.length > 0 && (
          <div>
            <div className="flex items-center gap-2 text-xs text-foreground/60 mb-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Enviando {progress.current} de {progress.total}...
            </div>
            <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%` }}
              />
            </div>
          </div>
        )}

        <Button
          onClick={handleSend}
          disabled={sending || !canWrite || (recipients.length === 0 && (!recipientName || !recipientEmail))}
          className="w-full"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {sending
            ? "Enviando..."
            : recipients.length > 0
              ? `Enviar divulgação e convites (${recipients.length})`
              : "Enviar E-mail"}
        </Button>

        {results && (
          <div className="space-y-3">
            {results.succeeded.length > 0 && (
              <div className="p-3 rounded-lg bg-primary/10 text-primary text-sm">
                <div className="flex items-center gap-2 font-semibold mb-1">
                  <CheckCircle2 className="w-4 h-4" />
                  {results.succeeded.length} destinatário{results.succeeded.length > 1 ? "s" : ""} processado{results.succeeded.length > 1 ? "s" : ""} com sucesso
                </div>
                <p className="text-xs text-primary/70 break-all">{results.succeeded.join(", ")}</p>
              </div>
            )}
            {results.failed.length > 0 && (
              <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
                <div className="flex items-center gap-2 font-semibold mb-1">
                  <AlertCircle className="w-4 h-4" />
                  {results.failed.length} falha{results.failed.length > 1 ? "s" : ""}
                </div>
                <ul className="text-xs space-y-1">
                  {results.failed.map((f, i) => (
                    <li key={i}><span className="font-medium">{f.email}:</span> {f.error}</li>
                  ))}
                </ul>
                <p className="text-xs mt-1.5 text-destructive/70">Os destinatários com falha permanecem na lista para nova tentativa.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}