import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { formatDate } from "@/utils/formatDate";
import { X, Loader2, Save } from "lucide-react";

const MAINTENANCE_TYPES = ["Preventiva", "Corretiva", "Atualização", "Instalação", "Diagnóstico", "Outro"];
const STATUS_OPTIONS = [
  { value: "scheduled", label: "Agendada" },
  { value: "in_progress", label: "Em andamento" },
  { value: "completed", label: "Concluída" },
];

export default function AssetMaintenanceForm({ asset, onSave, onClose }) {
  const { user } = useAuth();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [form, setForm] = useState({
    maintenance_type: "Preventiva",
    description: "",
    performed_date: today,
    technician: user?.full_name || user?.email || "",
    status: "completed",
    cost: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const handleChange = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.description.trim()) {
      toast({ title: "Campo obrigatório", description: "Descrição é obrigatória.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        asset_id: asset.id,
        cost: form.cost ? Number(form.cost) : undefined,
      };
      await base44.entities.AssetMaintenance.create(payload);
      toast({ title: "Manutenção registrada", description: `Manutenção registrada para ${asset.hostname}.` });
      onSave();
    } catch (err) {
      toast({ title: "Erro ao registrar manutenção", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const inputClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors";
  const labelClass = "block text-xs font-semibold text-foreground/70 mb-1";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4" onClick={() => !saving && onClose()}>
      <div className="w-full max-w-md bg-white rounded-2xl border border-border shadow-xl flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <div>
            <h3 className="text-lg font-heading font-bold text-foreground">Registrar Manutenção</h3>
            <p className="text-xs text-foreground/50 mt-0.5 font-mono-tech">{asset.hostname}</p>
          </div>
          <button onClick={() => !saving && onClose()} className="p-2 rounded-md hover:bg-secondary transition-colors shrink-0">
            <X className="w-5 h-5 text-foreground/50" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto flex-1 space-y-4">
          <div>
            <label className={labelClass}>Tipo</label>
            <select value={form.maintenance_type} onChange={e => handleChange("maintenance_type", e.target.value)} className={inputClass} disabled={saving}>
              {MAINTENANCE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Descrição *</label>
            <textarea value={form.description} onChange={e => handleChange("description", e.target.value)} rows={3} className={`${inputClass} resize-none`} placeholder="Troca de disco, atualização de SO..." disabled={saving} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Data</label>
              <input type="date" value={form.performed_date} onChange={e => handleChange("performed_date", e.target.value)} className={inputClass} disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select value={form.status} onChange={e => handleChange("status", e.target.value)} className={inputClass} disabled={saving}>
                {STATUS_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Técnico</label>
              <input value={form.technician} onChange={e => handleChange("technician", e.target.value)} className={inputClass} disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Custo (R$)</label>
              <input type="number" step="0.01" value={form.cost} onChange={e => handleChange("cost", e.target.value)} className={inputClass} placeholder="0,00" disabled={saving} />
            </div>
          </div>
          <div>
            <label className={labelClass}>Observações</label>
            <textarea value={form.notes} onChange={e => handleChange("notes", e.target.value)} rows={2} className={`${inputClass} resize-none`} disabled={saving} />
          </div>
        </form>
        <div className="flex justify-end gap-2 p-5 border-t border-border shrink-0">
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 text-sm rounded-md border border-border text-foreground/70 hover:bg-secondary transition-colors disabled:opacity-50">Cancelar</button>
          <button type="submit" onClick={handleSubmit} disabled={saving} className="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Registrar
          </button>
        </div>
      </div>
    </div>
  );
}