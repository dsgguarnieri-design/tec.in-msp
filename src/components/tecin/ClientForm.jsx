import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { Upload, Loader2 } from "lucide-react";
import { SLA_HOUR_OPTIONS } from "@/utils/ticketSla";

const EMPTY = { name: "", company: "", phone: "", email: "", observations: "", status: "active", contract_type: "avulsa", sla_hours: 24, logo_url: "" };

export default function ClientForm({ client, open, onOpenChange, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(client ? { ...EMPTY, ...client } : EMPTY);
    }
  }, [client, open]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setForm((prev) => ({ ...prev, logo_url: file_url }));
    } catch (err) {
      console.error(err);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
        name: form.name,
        company: form.company,
        phone: form.phone,
        email: form.email,
        observations: form.observations,
        status: form.status,
        contract_type: form.contract_type,
        sla_hours: Number(form.sla_hours) || 0,
        logo_url: form.logo_url || "",
      };
      if (client) {
        await base44.entities.Client.update(client.id, payload);
      } else {
        await base44.entities.Client.create(payload);
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const inputCls = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{client ? "Editar Empresa" : "Nova Empresa"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Logo upload */}
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Logo da Empresa</label>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-lg border border-input bg-white flex items-center justify-center overflow-hidden shrink-0">
                {form.logo_url ? (
                  <img src={form.logo_url} alt="Logo" className="w-full h-full object-contain" />
                ) : (
                  <Upload className="w-5 h-5 text-foreground/30" />
                )}
              </div>
              <div className="flex-1">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  disabled={uploadingLogo}
                  className="text-sm w-full"
                />
                {uploadingLogo && (
                  <p className="text-xs text-foreground/50 mt-1 flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Enviando...
                  </p>
                )}
                {form.logo_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, logo_url: "" })}
                    className="text-xs text-destructive hover:underline mt-1"
                  >
                    Remover logo
                  </button>
                )}
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Nome *</label>
            <input type="text" name="name" required value={form.name} onChange={handleChange} className={inputCls} placeholder="Nome da empresa" />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Empresa</label>
              <input type="text" name="company" value={form.company} onChange={handleChange} className={inputCls} placeholder="Nome da empresa" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Telefone</label>
              <input type="tel" name="phone" value={form.phone} onChange={handleChange} className={inputCls} placeholder="+55 (00) 00000-0000" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">E-mail</label>
            <input type="email" name="email" value={form.email} onChange={handleChange} className={inputCls} placeholder="email@empresa.com" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Observações</label>
            <textarea name="observations" value={form.observations} onChange={handleChange} rows={3} className={`${inputCls} resize-none`} placeholder="Anotações sobre a empresa..." />
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Tipo de Contratação</label>
              <select name="contract_type" value={form.contract_type} onChange={handleChange} className={inputCls}>
                <option value="contrato">Contrato (Recorrente)</option>
                <option value="avulsa">Avulsa (Por demanda)</option>
                <option value="ambos">Contrato e Avulsa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground/70 mb-1.5">SLA de Atendimento</label>
              <select name="sla_hours" value={form.sla_hours ?? 24} onChange={handleChange} className={inputCls}>
                {SLA_HOUR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Status</label>
              <select name="status" value={form.status} onChange={handleChange} className={inputCls}>
                <option value="active">Ativo</option>
                <option value="inactive">Inativo</option>
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={loading}>{loading ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}