import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/use-toast";

const PROVIDERS = [
  { value: "onedrive", label: "OneDrive (M365)" },
  { value: "exchange_mail", label: "E-mail Exchange (M365)" },
  { value: "sharepoint", label: "SharePoint (M365)" },
  { value: "teams", label: "Teams (M365)" },
  { value: "gdrive", label: "Google Drive (Workspace)" },
  { value: "gmail", label: "Gmail (Workspace)" },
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
    encryption_password: editItem.encryption_password || "",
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
  });
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const filteredConnections = connections.filter(c => !form.client_id || c.client_id === form.client_id);

  const handleSubmit = async () => {
    if (!form.client_id || !form.provider || !form.destination_storage_id || !form.tenant_id) {
      toast({ title: "Preencha todos os campos obrigatórios", variant: "destructive" });
      return;
    }
    if (form.encryption_enabled && !form.encryption_password) {
      toast({ title: "Defina a senha de criptografia", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const providerLabel = PROVIDERS.find(p => p.value === form.provider)?.label || form.provider;
      const sourceData = {
        ...form,
        display_name: form.display_name || providerLabel,
      };
      if (editItem) {
        await base44.entities.SaaSSource.update(editItem.id, sourceData);
        toast({ title: "Fonte SaaS atualizada" });
      } else {
        await base44.entities.SaaSSource.create({ ...sourceData, status: "connected", connected_by: "" });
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editItem ? "Editar Fonte SaaS" : "Adicionar Fonte SaaS"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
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
          </div>

          <div>
            <Label className="text-xs">E-mail do Admin (consentimento)</Label>
            <Input
              placeholder="admin@empresa.com.br"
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
                placeholder="Senha para cifrar/decifrar backups"
                value={form.encryption_password}
                onChange={e => setForm(f => ({ ...f, encryption_password: e.target.value }))}
              />
              <p className="text-xs text-foreground/40 mt-1">Guarde esta senha em local seguro — sem ela, o restore é impossível</p>
            </div>
          )}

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