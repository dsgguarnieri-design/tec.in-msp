import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";

const EMPTY = { name: "", company: "", phone: "", email: "", observations: "", status: "active" };

export default function ClientForm({ client, open, onOpenChange, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(client ? { ...EMPTY, ...client } : EMPTY);
    }
  }, [client, open]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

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
          <div>
            <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Status</label>
            <select name="status" value={form.status} onChange={handleChange} className={inputCls}>
              <option value="active">Ativo</option>
              <option value="inactive">Inativo</option>
            </select>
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