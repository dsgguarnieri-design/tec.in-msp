import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { Users, Plus, Send, Loader2, X, CheckCircle2, AlertCircle, Building2 } from "lucide-react";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function DivulgacaoMassInvite({ clients, role, canWrite }) {
  const { toast } = useToast();
  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [clientId, setClientId] = useState("");
  const [recipients, setRecipients] = useState([]);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [results, setResults] = useState(null);

  const selectedClient = clients.find((c) => c.id === clientId);
  const isGestor = role === "gestor";

  const addRecipients = () => {
    const parts = emailInput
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
        name: parts.length === 1 ? nameInput.trim() : "",
        email,
      });
    });

    if (added.length > 0) setRecipients([...recipients, ...added]);
    if (ignored.length > 0) {
      toast({ title: "E-mails ignorados", description: ignored.join(", "), variant: "destructive" });
    }
    setEmailInput("");
    setNameInput("");
  };

  const removeRecipient = (email) => {
    setRecipients(recipients.filter((r) => r.email !== email));
  };

  const sendAll = async () => {
    if (recipients.length === 0) return;
    setSending(true);
    setResults(null);
    setProgress({ current: 0, total: recipients.length });

    const succeeded = [];
    const failed = [];
    const inviteRole = isGestor || role === "tecnico" ? "user" : role;
    const companyName = selectedClient ? selectedClient.company || selectedClient.name || "" : "";
    const appUrl = "https://tecinmsp.com.br";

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
          await base44.users.inviteUser(r.email, inviteRole);
          try {
            await base44.entities.InvitedEmail.create({
              email: r.email.toLowerCase(),
              role,
              client_id: clientId || undefined,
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
        title: "Convites enviados",
        description: `${succeeded.length} de ${succeeded.length + failed.length} destinatários processados com sucesso.`,
      });
    }
  };

  return (
    <div className="bg-card rounded-xl border border-border p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-primary" />
          <h3 className="text-sm font-heading font-bold text-foreground">Convites em Massa</h3>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-secondary text-foreground/70">
          {isGestor ? "Modelo Gestor" : "Modelo Usuário"}
        </span>
      </div>
      <p className="text-xs text-foreground/50 mb-4">
        Adicione e-mails à lista (um por vez ou colando vários separados por vírgula) e envie a divulgação + convite de
        acesso para todos de uma vez. O envio é feito sequencialmente para evitar limites de taxa.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2 mb-2">
        <input
          type="text"
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          placeholder="Nome (opcional)"
          disabled={!canWrite || sending}
          className="px-3 py-2 rounded-md border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
        />
        <input
          type="email"
          value={emailInput}
          onChange={(e) => setEmailInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (canWrite && !sending) addRecipients();
            }
          }}
          placeholder="email@empresa.com.br (Enter para adicionar)"
          disabled={!canWrite || sending}
          className="px-3 py-2 rounded-md border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
        />
        <Button type="button" variant="outline" onClick={addRecipients} disabled={!canWrite || sending || !emailInput.trim()}>
          <Plus className="w-4 h-4 mr-1" /> Adicionar
        </Button>
      </div>

      <div className="mb-4">
        <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Empresa (opcional)</label>
        <select
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          disabled={!canWrite || sending}
          className="w-full px-3 py-2 rounded-md border border-input bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
        >
          <option value="">Sem empresa específica</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>{c.company || c.name || "Sem nome"}</option>
          ))}
        </select>
        {selectedClient && (
          <div className="flex items-center gap-1.5 text-xs text-primary bg-primary/5 rounded-lg px-3 py-2 mt-2">
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>A empresa <strong>{selectedClient.company || selectedClient.name}</strong> será compartilhada automaticamente quando os usuários concluírem o cadastro.</span>
          </div>
        )}
      </div>

      {recipients.length > 0 && (
        <div className="mb-4">
          <div className="text-xs font-semibold text-foreground/70 mb-1.5">
            Lista de destinatários ({recipients.length})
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
                  aria-label={`Remover ${r.email}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {sending && (
        <div className="mb-4">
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
        type="button"
        onClick={sendAll}
        disabled={!canWrite || sending || recipients.length === 0}
        className="w-full sm:w-auto"
      >
        {sending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
        {sending
          ? "Enviando convites..."
          : `Enviar divulgação e convite${recipients.length > 1 ? "s" : ""} para ${recipients.length || ""} destinatário${recipients.length > 1 ? "s" : ""}`}
      </Button>

      {results && (
        <div className="mt-5 space-y-3">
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
            </div>
          )}
        </div>
      )}
    </div>
  );
}