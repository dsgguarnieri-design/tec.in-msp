import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Mail, Send, Loader2, CheckCircle2, AlertCircle, Building2 } from "lucide-react";

export default function BulkInvite({ onDone }) {
  const [emails, setEmails] = useState("");
  const [role, setRole] = useState("user");
  const [clientId, setClientId] = useState("");
  const [clients, setClients] = useState([]);
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState(null);

  useEffect(() => {
    base44.entities.Client.list("-name", 500)
      .then(setClients)
      .catch(() => {});
  }, []);

  const parseEmails = (text) =>
    text
      .split(/[\n,;]+/)
      .map((e) => e.trim())
      .filter((e) => e.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const list = parseEmails(emails);
    if (list.length === 0) return;

    setSending(true);
    setResults(null);

    const succeeded = [];
    const failed = [];

    const inviteRole = (role === "gestor" || role === "tecnico") ? "user" : role;
    const clientName = clients.find((c) => c.id === clientId)?.name;
    for (const email of list) {
      try {
        await base44.users.inviteUser(email, inviteRole);
        try {
          await base44.entities.InvitedEmail.create({
            email: email.toLowerCase(),
            role,
            client_id: clientId || undefined,
            used: false
          });
        } catch (_) { /* não bloqueia o fluxo se já existir */ }
        // E-mail complementar com o link direto de cadastro (o convite padrão cai na home)
        try {
          await base44.functions.invoke("sendInviteEmail", {
            email: email.trim(),
            role,
            clientName: clientName || undefined,
            appUrl: window.location.origin,
          });
        } catch (_) { /* convite da plataforma já foi enviado */ }
        succeeded.push(email);
      } catch (err) {
        failed.push({ email, error: err.message || "Erro ao convidar" });
      }
    }

    setResults({ succeeded, failed, total: list.length });
    setSending(false);
    if (succeeded.length > 0) {
      setEmails("");
      onDone?.();
    }
  };

  const validCount = parseEmails(emails).length;
  const selectedClient = clients.find((c) => c.id === clientId);

  return (
    <div className="bg-card rounded-xl border border-border p-6 mb-6">
      <div className="flex items-center gap-2 mb-4">
        <Mail className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-heading font-bold text-foreground">Convite em Lote</h2>
      </div>
      <p className="text-xs text-foreground/50 mb-4">
        Cole abaixo os e-mails separados por vírgula, ponto e vírgula ou um por linha. Todos receberão o convite com o perfil selecionado.
        {selectedClient && <> A empresa <strong className="text-foreground/70">{selectedClient.name}</strong> será compartilhada automaticamente.</>}
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">
            E-mails {validCount > 0 && <span className="text-primary font-normal">({validCount} válido{validCount > 1 ? "s" : ""})</span>}
          </Label>
          <textarea
            value={emails}
            onChange={(e) => setEmails(e.target.value)}
            rows={6}
            placeholder={"usuario1@empresa.com\nusuario2@empresa.com\nusuario3@empresa.com"}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors resize-none font-mono-tech"
            required
          />
        </div>
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1">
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
          <div className="flex-1">
            <Label className="block text-xs font-semibold text-foreground/70 mb-1.5">Empresa (opcional)</Label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
            >
              <option value="">Sem empresa específica</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.name || c.company || "Sem Nome"}</option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={sending || validCount === 0} className="h-10 sm:w-auto">
            {sending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
            {sending ? "Enviando convites..." : `Enviar ${validCount > 0 ? validCount : ""} convite${validCount > 1 ? "s" : ""}`}
          </Button>
        </div>
        {selectedClient && (
          <div className="flex items-center gap-1.5 text-xs text-primary bg-primary/5 rounded-lg px-3 py-2">
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>A empresa <strong>{selectedClient.name}</strong> e seus ativos/documentos serão compartilhados automaticamente quando os usuários concluírem o cadastro.</span>
          </div>
        )}
      </form>

      {results && (
        <div className="mt-5 space-y-3">
          {results.succeeded.length > 0 && (
            <div className="p-3 rounded-lg bg-primary/10 text-primary text-sm">
              <div className="flex items-center gap-2 font-semibold mb-1">
                <CheckCircle2 className="w-4 h-4" />
                {results.succeeded.length} convite{results.succeeded.length > 1 ? "s" : ""} enviado{results.succeeded.length > 1 ? "s" : ""} com sucesso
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