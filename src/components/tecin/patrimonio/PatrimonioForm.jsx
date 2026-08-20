import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/utils/patrimonio";
import { generateNextTag } from "@/utils/patrimonioTag";
import { Loader2, Upload, X, Wand2 } from "lucide-react";

const inputSelectClass = "mt-1 w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

export default function PatrimonioForm({ open, onOpenChange, onSaved, clients, assets, items, item, defaultClientId, prefillTag }) {
  const { toast } = useToast();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingInvoice, setUploadingInvoice] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (item) {
      setForm({ ...item });
    } else {
      setForm({
        client_id: defaultClientId || clients[0]?.id || "",
        patrimony_tag: prefillTag || "",
        name: "",
        category: "computador",
        manufacturer: "",
        model: "",
        serial_number: "",
        location: "",
        responsible_person: "",
        responsible_email: "",
        purchase_date: "",
        purchase_value: "",
        useful_life_years: 5,
        warranty_expiration: "",
        status: "em_uso",
        refurbished: false,
        disposal_date: "",
        disposal_method: "",
        disposal_vendor: "",
        disposal_certificate_url: "",
        energy_notes: "",
        notes: "",
        photo_url: "",
        invoice_url: "",
        invoice_name: "",
        linked_asset_id: "",
      });
    }
  }, [open, item, defaultClientId, clients, prefillTag]);

  if (!open || !form) return null;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const clientAssets = (assets || []).filter((a) => a.client_id === form.client_id);

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await base44.integrations.Core.UploadFile({ file });
      set("photo_url", res.file_url);
      toast({ title: "Foto enviada" });
    } catch (err) {
      toast({ title: "Erro no upload", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleInvoice = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingInvoice(true);
    try {
      const res = await base44.integrations.Core.UploadFile({ file });
      set("invoice_url", res.file_url);
      set("invoice_name", file.name);
      toast({ title: "Nota fiscal enviada" });
    } catch (err) {
      toast({ title: "Erro no upload", description: err.message, variant: "destructive" });
    } finally {
      setUploadingInvoice(false);
    }
  };

  const handleSubmit = async () => {
    if (!form.name?.trim()) { toast({ title: "Informe o nome do item", variant: "destructive" }); return; }
    if (!form.client_id) { toast({ title: "Selecione a empresa", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const payload = { ...form };
      if (payload.purchase_value === "") payload.purchase_value = null;
      const isEdit = Boolean(item?.id);
      const result = await base44.functions.invoke("managePatrimonio", {
        action: isEdit ? "update" : "create",
        item: payload,
        client_id: form.client_id,
        id: isEdit ? item.id : undefined,
      });
      if (result.data?.success === false) throw new Error(result.data.error || "Falha ao salvar");
      toast({ title: isEdit ? "Item atualizado" : "Item cadastrado", description: form.name });
      onOpenChange(false);
      onSaved?.();
    } catch (err) {
      toast({ title: "Erro ao salvar", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item ? "Editar item de patrimônio" : "Novo item de patrimônio"}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {clients && clients.length >= 1 && (
            <div className="col-span-full">
              <Label>Empresa *</Label>
              <select value={form.client_id} onChange={(e) => setForm((f) => ({ ...f, client_id: e.target.value, linked_asset_id: "" }))} className={inputSelectClass}>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <Label>Etiqueta (nº patrimônio)</Label>
            <div className="flex gap-2">
              <Input value={form.patrimony_tag} onChange={(e) => set("patrimony_tag", e.target.value)} placeholder="PAT-00001" />
              <Button type="button" variant="outline" size="icon" title="Gerar etiqueta automática" onClick={() => {
                const c = clients.find((x) => x.id === form.client_id);
                const tag = generateNextTag(items || [], form.client_id, c?.patrimony_prefix || "", c?.patrimony_digits || 4);
                set("patrimony_tag", tag);
              }}>
                <Wand2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div>
            <Label>Nome do item *</Label>
            <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex: Notebook Dell Latitude" />
          </div>
          <div>
            <Label>Categoria</Label>
            <select value={form.category} onChange={(e) => set("category", e.target.value)} className={inputSelectClass}>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <Label>Status</Label>
            <select value={form.status} onChange={(e) => set("status", e.target.value)} className={inputSelectClass}>
              {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div><Label>Fabricante</Label><Input value={form.manufacturer} onChange={(e) => set("manufacturer", e.target.value)} /></div>
          <div><Label>Modelo</Label><Input value={form.model} onChange={(e) => set("model", e.target.value)} /></div>
          <div><Label>Número de série</Label><Input value={form.serial_number} onChange={(e) => set("serial_number", e.target.value)} /></div>
          <div><Label>Local / Setor</Label><Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="Ex: Financeiro" /></div>
          <div><Label>Responsável</Label><Input value={form.responsible_person} onChange={(e) => set("responsible_person", e.target.value)} /></div>
          <div><Label>E-mail do responsável</Label><Input value={form.responsible_email} onChange={(e) => set("responsible_email", e.target.value)} /></div>
          <div><Label>Data de aquisição</Label><Input type="date" value={form.purchase_date || ""} onChange={(e) => set("purchase_date", e.target.value)} /></div>
          <div><Label>Valor de aquisição (R$)</Label><Input type="number" value={form.purchase_value ?? ""} onChange={(e) => set("purchase_value", e.target.value === "" ? "" : Number(e.target.value))} /></div>
          <div><Label>Vida útil (anos)</Label><Input type="number" value={form.useful_life_years ?? 5} onChange={(e) => set("useful_life_years", Number(e.target.value) || 0)} /></div>
          <div><Label>Garantia até</Label><Input type="date" value={form.warranty_expiration || ""} onChange={(e) => set("warranty_expiration", e.target.value)} /></div>
          <div className="col-span-full rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4">
            <h3 className="text-sm font-bold text-foreground">Ciclo de vida e TI Verde</h3>
            <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" checked={Boolean(form.refurbished)} onChange={(e) => set("refurbished", e.target.checked)} className="h-4 w-4 accent-emerald-600" />
              Equipamento reparado ou recondicionado para prolongar a vida útil
            </label>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div><Label htmlFor="disposal-date">Data de destinação</Label><Input id="disposal-date" type="date" value={form.disposal_date || ""} onChange={(e) => set("disposal_date", e.target.value)} /></div>
              <div><Label htmlFor="disposal-method">Destino</Label><select id="disposal-method" value={form.disposal_method || ""} onChange={(e) => set("disposal_method", e.target.value)} className={inputSelectClass}><option value="">— Não informado —</option><option value="reciclagem_certificada">Reciclagem certificada</option><option value="doacao">Doação</option><option value="reuso_interno">Reuso interno</option><option value="revenda">Revenda</option><option value="descarte_comum">Descarte comum</option><option value="outro">Outro</option></select></div>
              <div><Label htmlFor="disposal-vendor">Empresa/organização receptora</Label><Input id="disposal-vendor" value={form.disposal_vendor || ""} onChange={(e) => set("disposal_vendor", e.target.value)} /></div>
              <div><Label htmlFor="disposal-certificate">Comprovante ou certificado (URL)</Label><Input id="disposal-certificate" type="url" value={form.disposal_certificate_url || ""} onChange={(e) => set("disposal_certificate_url", e.target.value)} placeholder="https://..." /></div>
            </div>
            <div className="mt-3"><Label htmlFor="energy-notes">Eficiência e política de energia</Label><Textarea id="energy-notes" value={form.energy_notes || ""} onChange={(e) => set("energy_notes", e.target.value)} rows={2} placeholder="Consumo conhecido, perfil de energia, restrições operacionais..." /></div>
          </div>
          <div className="col-span-full">
            <Label>Vincular a ativo monitorado (opcional)</Label>
            <select value={form.linked_asset_id} onChange={(e) => set("linked_asset_id", e.target.value)} className={inputSelectClass}>
              <option value="">— Nenhum —</option>
              {clientAssets.map((a) => <option key={a.id} value={a.id}>{a.hostname} ({a.asset_type})</option>)}
            </select>
          </div>
          <div className="col-span-full">
            <Label>Observações</Label>
            <Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2} />
          </div>
          <div className="col-span-full">
            <Label>Foto do item</Label>
            <div className="mt-1 flex items-center gap-3">
              {form.photo_url && <img src={form.photo_url} alt="Foto" className="w-20 h-20 rounded-md object-cover border" />}
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-input bg-transparent text-sm cursor-pointer hover:bg-accent">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{form.photo_url ? "Trocar foto" : "Enviar foto"}</span>
                <input type="file" accept="image/*" className="hidden" onChange={handlePhoto} disabled={uploading} />
              </label>
              {form.photo_url && (
                <button type="button" onClick={() => set("photo_url", "")} className="p-1.5 rounded-md hover:bg-destructive/10 text-destructive">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
          <div className="col-span-full">
            <Label>Nota fiscal</Label>
            <div className="mt-1 flex items-center gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-md border border-input bg-transparent text-sm cursor-pointer hover:bg-accent">
                {uploadingInvoice ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{form.invoice_url ? "Trocar nota fiscal" : "Enviar nota fiscal"}</span>
                <input type="file" accept="application/pdf,image/*" className="hidden" onChange={handleInvoice} disabled={uploadingInvoice} />
              </label>
              {form.invoice_name && (
                <span className="text-sm text-foreground/70 truncate max-w-[240px]">{form.invoice_name}</span>
              )}
              {form.invoice_url && (
                <button type="button" onClick={() => { set("invoice_url", ""); set("invoice_name", ""); }} className="p-1.5 rounded-md hover:bg-destructive/10 text-destructive">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={saving || uploading || uploadingInvoice}>
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
            {item ? "Salvar alterações" : "Cadastrar item"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
