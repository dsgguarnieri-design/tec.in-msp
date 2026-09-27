import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { saveBackupConfiguration } from "./configurationApi";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { FolderTree, Link2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import SaasFolderPicker from "./SaasFolderPicker";
import SaasMailboxPicker from "./SaasMailboxPicker";
import { Mail } from "lucide-react";

const PROVIDERS = [
  { value: "onedrive", label: "OneDrive (M365)" },
  { value: "exchange_mail", label: "E-mail Exchange (M365)" },
  { value: "sharepoint", label: "SharePoint (M365)" },
  { value: "teams", label: "Teams (M365)" },
];

export default function AddSaaSSourceDialog({ clients, connections, onClose, onSaved, editItem }) {
  const [form, setForm] = useState(editItem ? {
    client_id: editItem.client_id || "",
    provider: editItem.provider || "onedrive",
    tenant_id: editItem.tenant_id || "",
    admin_consent_email: editItem.admin_consent_email || "",
    display_name: editItem.display_name || "",
    destination_storage_id: editItem.destination_storage_id || "",
    secondary_storage_connection_id: editItem.secondary_storage_connection_id || "",
    dr_replication_enabled: editItem.dr_replication_enabled || false,
    encryption_enabled: editItem.encryption_enabled ?? true,
    encryption_password: "",
    retention_days: editItem.retention_days ?? 30,
    folder_selection: Array.isArray(editItem.folder_selection) ? editItem.folder_selection : [],
    mailbox_selection: Array.isArray(editItem.mailbox_selection) ? editItem.mailbox_selection : [],
  } : {
    client_id: "",
    provider: "onedrive",
    tenant_id: "",
    admin_consent_email: "",
    display_name: "",
    destination_storage_id: "",
    secondary_storage_connection_id: "",
    dr_replication_enabled: false,
    encryption_enabled: true,
    encryption_password: "",
    retention_days: 30,
    folder_selection: [],
    mailbox_selection: [],
  });
  // Troca da senha de criptografia: so e aceita mediante a senha atual
  const originalPassword = "";
  const [currentPassword, setCurrentPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [showFolders, setShowFolders] = useState(false);
  const [showMailboxes, setShowMailboxes] = useState(false);
  const [consenting, setConsenting] = useState(false);
  const [consentRequested, setConsentRequested] = useState(false);
  const { toast } = useToast();

  const filteredConnections = connections.filter(c => !form.client_id || c.client_id === form.client_id);

  const isM365 = !form.provider?.startsWith("g");
  const tenantTrim = (form.tenant_id || "").trim();
  const tenantValid = /^[0-9a-fA-F-]{36}$/.test(tenantTrim) ||
    (!tenantTrim.includes("@") && /^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}$/.test(tenantTrim));

  const handleRequestConsent = async () => {
    if (!tenantValid) {
      toast({
        title: "Tenant ID inválido",
        description: "Informe o GUID do tenant ou o domínio (ex: empresa.onmicrosoft.com) — não o e-mail do admin.",
        variant: "destructive",
      });
      return;
    }
    setConsenting(true);
    try {
      const resp = await base44.functions.invoke("m365AdminConsent", { tenant_id: form.tenant_id });
      if (resp.data?.success && resp.data?.consent_url) {
        window.open(resp.data.consent_url, "_blank");
        setConsentRequested(true);
        toast({ title: "Consentimento solicitado", description: "Conclua o login como admin do tenant na aba que foi aberta." });
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha ao gerar URL de consentimento", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setConsenting(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.client_id || !form.provider || !form.destination_storage_id || !form.tenant_id) {
      toast({ title: "Preencha todos os campos obrigatórios", variant: "destructive" });
      return;
    }
    if (isM365 && !tenantValid) {
      toast({
        title: "Tenant ID inválido",
        description: "Informe o GUID do tenant ou o domínio (ex: empresa.onmicrosoft.com) — não o e-mail do admin.",
        variant: "destructive",
      });
      return;
    }
    if (form.encryption_enabled && !form.encryption_password && !editItem?.has_encryption_password) {
      toast({ title: "Defina a senha de criptografia", variant: "destructive" });
      return;
    }
    if (editItem?.has_encryption_password && form.encryption_password && !currentPassword) {
      toast({
        title: "Troca de senha negada",
        description: "Informe a senha de criptografia atual para alterá-la.",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const providerLabel = PROVIDERS.find(p => p.value === form.provider)?.label || form.provider;
      const sourceData = {
        ...form,
        display_name: form.display_name || providerLabel,
      };
      if (!["onedrive", "sharepoint"].includes(sourceData.provider)) sourceData.folder_selection = [];
      if (sourceData.provider !== "exchange_mail") sourceData.mailbox_selection = [];
      if (editItem) {
        await saveBackupConfiguration("source", editItem.id, sourceData, currentPassword);
        toast({ title: "Fonte SaaS atualizada" });
      } else {
        await saveBackupConfiguration("source", null, sourceData);
        toast({ title: "Fonte SaaS adicionada", description: "Solicite o consentimento do admin do tenant para ativar." });
      }
      onSaved();
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[85vh] grid-rows-[auto_minmax(0,1fr)_auto]">
        <DialogHeader>
          <DialogTitle>{editItem ? "Editar Fonte SaaS" : "Adicionar Fonte SaaS"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 min-h-0 overflow-y-auto pr-1">
          <div>
            <Label className="text-xs">Cliente *</Label>
            <Select value={form.client_id} onValueChange={v => setForm(f => ({ ...f, client_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
              <SelectContent>
                {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs">Serviço *</Label>
            <Select value={form.provider} onValueChange={v => setForm(f => ({ ...f, provider: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROVIDERS.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs">
              {form.provider?.startsWith("g") ? "Domínio Google Workspace *" : "Microsoft Tenant ID *"}
            </Label>
            <Input
              placeholder={form.provider?.startsWith("g") ? "ex: empresa.com.br" : "ex: 11111111-2222-3333-4444-555555555555"}
              value={form.tenant_id}
              onChange={e => setForm(f => ({ ...f, tenant_id: e.target.value }))}
            />
            <p className="text-xs text-foreground/40 mt-1">
              {form.provider?.startsWith("g")
                ? "Domínio do Google Workspace do cliente"
                : "Encontrado em Azure AD → Overview → Tenant ID"}
            </p>
            {!form.provider?.startsWith("g") && (
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  disabled={!tenantValid || consenting}
                  onClick={handleRequestConsent}
                >
                  <Link2 className="w-3 h-3 mr-1" />
                  {consenting ? "Abrindo…" : "Solicitar consentimento"}
                </Button>
                {consentRequested && (
                  <span className="text-[11px] text-green-600">
                    Solicitado — conclua o login como admin na aba aberta
                  </span>
                )}
              </div>
            )}
          </div>

          {["onedrive", "sharepoint"].includes(form.provider) && (
            <div className="rounded-lg border p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <Label className="text-xs">Escopo de Pastas ({form.provider === "sharepoint" ? "SharePoint" : "OneDrive"})</Label>
                  <p className="text-xs text-foreground/40">
                    {form.folder_selection.length === 0
                      ? (form.provider === "sharepoint"
                          ? "Sem seleção: todos os sites e bibliotecas"
                          : "Sem seleção: todas as pastas de todos os usuários")
                      : `${form.folder_selection.length} item(ns) selecionado(s)`}
                  </p>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {form.folder_selection.length > 0 && (
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setForm(f => ({ ...f, folder_selection: [] }))}>
                      Limpar
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!form.tenant_id} onClick={() => setShowFolders(true)}>
                    <FolderTree className="w-3 h-3 mr-1" /> Selecionar
                  </Button>
                </div>
              </div>
              {form.folder_selection.length > 0 && (
                <div className="text-[11px] text-foreground/50 space-y-0.5 max-h-24 overflow-y-auto border-t pt-1.5">
                  {form.folder_selection.slice(0, 8).map(s => (
                    <div key={`${s.user_id}-${s.folder_id}`} className="truncate">
                      {s.user_email} →{" "}
                      {s.folder_id === "root"
                        ? (form.provider === "sharepoint" ? "biblioteca inteira" : "OneDrive inteiro")
                        : String(s.folder_id || "").startsWith("file:")
                          ? `arquivo: ${s.folder_name}`
                          : `/${s.path}`}
                    </div>
                  ))}
                  {form.folder_selection.length > 8 && (
                    <div className="text-foreground/40">+ {form.folder_selection.length - 8} mais…</div>
                  )}
                </div>
              )}
            </div>
          )}

          {form.provider === "exchange_mail" && (
            <div className="rounded-lg border p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <Label className="text-xs">Escopo de Caixas de E-mail</Label>
                  <p className="text-xs text-foreground/40">
                    {form.mailbox_selection.length === 0
                      ? "Sem seleção: todas as contas do tenant"
                      : `${form.mailbox_selection.length} conta(s) selecionada(s)`}
                  </p>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {form.mailbox_selection.length > 0 && (
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setForm(f => ({ ...f, mailbox_selection: [] }))}>
                      Limpar
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!form.tenant_id} onClick={() => setShowMailboxes(true)}>
                    <Mail className="w-3 h-3 mr-1" /> Selecionar
                  </Button>
                </div>
              </div>
              {form.mailbox_selection.length > 0 && (
                <div className="text-[11px] text-foreground/50 space-y-0.5 max-h-24 overflow-y-auto border-t pt-1.5">
                  {form.mailbox_selection.slice(0, 8).map(s => (
                    <div key={s.user_id} className="truncate">{s.user_email}</div>
                  ))}
                  {form.mailbox_selection.length > 8 && (
                    <div className="text-foreground/40">+ {form.mailbox_selection.length - 8} mais…</div>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <Label className="text-xs">E-mail do Admin (consentimento)</Label>
            <Input
              placeholder="admin@empresa.com.br"
              name="saas-admin-consent-new"
              autoComplete="off"
              data-lpignore="true"
              data-1p-ignore="true"
              value={form.admin_consent_email}
              onChange={e => setForm(f => ({ ...f, admin_consent_email: e.target.value }))}
            />
            <p className="text-xs text-foreground/40 mt-1">E-mail do admin do cliente que concederá consentimento</p>
          </div>

          <div>
            <Label className="text-xs">Storage de Destino *</Label>
            <Select value={form.destination_storage_id} onValueChange={v => setForm(f => ({ ...f, destination_storage_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione o storage" /></SelectTrigger>
              <SelectContent>
                {filteredConnections.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.display_name} ({c.storage_type})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <Label className="text-xs">Criptografia AES-256</Label>
              <p className="text-xs text-foreground/40">Cifra arquivos antes do upload ao storage</p>
            </div>
            <Switch
              checked={form.encryption_enabled}
              onCheckedChange={v => setForm(f => ({ ...f, encryption_enabled: v }))}
            />
          </div>

          {form.encryption_enabled && (
            <div>
              <Label className="text-xs">Senha de Criptografia *</Label>
              <Input
                type="password"
                name="saas-encryption-password-new"
                autoComplete="new-password"
                data-lpignore="true"
                data-1p-ignore="true"
                placeholder={editItem?.has_encryption_password ? "Deixe vazio para manter a senha atual" : "Senha para cifrar/decifrar backups"}
                value={form.encryption_password}
                onChange={e => setForm(f => ({ ...f, encryption_password: e.target.value }))}
              />
              <p className="text-xs text-foreground/40 mt-1">Guarde esta senha em local seguro — sem ela, o restore é impossível</p>
              {editItem && form.encryption_password !== originalPassword && (
                <div className="mt-2">
                  <Label className="text-xs">Senha Atual *</Label>
                  <Input
                    type="password"
                    placeholder="Confirme a senha atual para autorizar a troca"
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                  />
                  <p className="text-xs text-amber-600 mt-1">Troca de senha exige a senha atual — sem ela a alteração é negada</p>
                </div>
              )}
            </div>
          )}

          <div>
            <Label className="text-xs">Retenção (dias)</Label>
            <Input
              type="number"
              min="0"
              value={form.retention_days}
              onChange={e => setForm(f => ({ ...f, retention_days: Number(e.target.value) }))}
            />
            <p className="text-xs text-foreground/40 mt-1">
              Prazo mínimo de retenção. Cópias necessárias a outros pontos de recuperação são preservadas. 0 = nunca apagar
            </p>
          </div>

          <div>
            <Label className="text-xs">Nome de Identificação (opcional)</Label>
            <Input
              placeholder="ex: OneDrive - Empresa XYZ"
              value={form.display_name}
              onChange={e => setForm(f => ({ ...f, display_name: e.target.value }))}
            />
          </div>

          <div className="border-t pt-3 space-y-3">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <Label className="text-xs">Replicação DR (Multi-região)</Label>
                <p className="text-xs text-foreground/40">Replica backups para um storage secundário</p>
              </div>
              <Switch
                checked={form.dr_replication_enabled}
                onCheckedChange={v => setForm(f => ({ ...f, dr_replication_enabled: v }))}
              />
            </div>
            {form.dr_replication_enabled && (
              <div>
                <Label className="text-xs">Storage Secundário (DR)</Label>
                <Select value={form.secondary_storage_connection_id} onValueChange={v => setForm(f => ({ ...f, secondary_storage_connection_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Selecione o storage de DR" /></SelectTrigger>
                  <SelectContent>
                    {filteredConnections.filter(c => c.id !== form.destination_storage_id).map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.display_name} ({c.storage_type})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </div>

        {showFolders && (
          <SaasFolderPicker
            tenantId={form.tenant_id}
            provider={form.provider}
            selection={form.folder_selection}
            onClose={() => setShowFolders(false)}
            onConfirm={(sel) => { setForm(f => ({ ...f, folder_selection: sel })); setShowFolders(false); }}
          />
        )}

        {showMailboxes && (
          <SaasMailboxPicker
            tenantId={form.tenant_id}
            selection={form.mailbox_selection}
            onClose={() => setShowMailboxes(false)}
            onConfirm={(sel) => { setForm(f => ({ ...f, mailbox_selection: sel })); setShowMailboxes(false); }}
          />
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button disabled={saving} onClick={handleSubmit}>
            {saving ? "Salvando…" : editItem ? "Salvar Alterações" : "Adicionar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}