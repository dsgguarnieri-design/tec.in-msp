import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { X, Loader2, Save, User, Link2 } from "lucide-react";
import { useIsDemoMode } from "@/contexts/DemoModeContext";
import { buildDemoUsersFromClients } from "@/utils/demoUsers";

const ASSET_TYPES = ["Servidor", "Workstation", "Notebook", "Switch", "Roteador", "Firewall", "NAS", "Impressora", "Outro"];
const STATUS_OPTIONS = [
  { value: "online", label: "Online" },
  { value: "offline", label: "Offline" },
  { value: "warning", label: "Atenção" },
];

export default function AssetForm({ asset, clients, onSave, onClose }) {
  const [form, setForm] = useState({
    hostname: "",
    client_id: "",
    asset_type: "Workstation",
    operating_system: "",
    ip_local: "",
    status: "offline",
    manufacturer: "",
    model: "",
    serial_number: "",
    cpu: "",
    ram: "",
    disk: "",
    location: "",
    warranty_expiration: "",
    notes: "",
    linked_user_email: "",
    logged_in_user: "",
  });
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState([]);

  useEffect(() => {
    if (asset) {
      setForm({
        hostname: asset.hostname || "",
        client_id: asset.client_id || "",
        asset_type: asset.asset_type || "Workstation",
        operating_system: asset.operating_system || "",
        ip_local: asset.ip_local || "",
        status: asset.status || "offline",
        manufacturer: asset.manufacturer || "",
        model: asset.model || "",
        serial_number: asset.serial_number || "",
        cpu: asset.cpu || "",
        ram: asset.ram || "",
        disk: asset.disk || "",
        location: asset.location || "",
        warranty_expiration: asset.warranty_expiration || "",
        notes: asset.notes || "",
        linked_user_email: asset.linked_user_email || "",
        logged_in_user: asset.logged_in_user || "",
      });
    }
  }, [asset]);

  const isDemoMode = useIsDemoMode();

  useEffect(() => {
    if (isDemoMode) {
      setUsers(buildDemoUsersFromClients(clients));
      return;
    }
    const loadUsers = async () => {
      try {
        const response = await base44.functions.invoke("listUsers", {});
        setUsers(response.data?.users || []);
      } catch (err) {
        console.error("Erro ao carregar usuários para vinculação do ativo:", err);
        toast({
          title: "Não foi possível carregar os usuários",
          description: "Verifique se a função listUsers está publicada no Base44.",
          variant: "destructive",
        });
      }
    };

    loadUsers();
  }, [isDemoMode, clients]);

  const handleChange = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.hostname.trim() || !form.client_id) {
      toast({ title: "Campos obrigatórios", description: "Hostname e empresa são obrigatórios.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const selectedClient = clients.find(c => c.id === form.client_id);
      const payload = { ...form, shared_with: selectedClient?.shared_with || [] };
      if (asset) {
        await base44.entities.Asset.update(asset.id, payload);
        toast({ title: "Ativo atualizado", description: `${form.hostname} foi atualizado com sucesso.` });
      } else {
        await base44.entities.Asset.create(payload);
        toast({ title: "Ativo criado", description: `${form.hostname} foi cadastrado com sucesso.` });
      }
      onSave();
    } catch (err) {
      toast({ title: "Erro ao salvar ativo", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const inputClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors";
  const labelClass = "block text-xs font-semibold text-foreground/70 mb-1";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4" onClick={() => !saving && onClose()}>
      <div className="w-full max-w-2xl bg-card rounded-2xl border border-border shadow-xl flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <h3 className="text-lg font-heading font-bold text-foreground">{asset ? "Editar Ativo" : "Novo Ativo"}</h3>
          <button onClick={() => !saving && onClose()} className="p-2 rounded-md hover:bg-secondary transition-colors shrink-0">
            <X className="w-5 h-5 text-foreground/50" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto flex-1 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Hostname *</label>
              <input value={form.hostname} onChange={e => handleChange("hostname", e.target.value)} className={inputClass} placeholder="SRV-DC01" disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Empresa *</label>
              <select value={form.client_id} onChange={e => handleChange("client_id", e.target.value)} className={inputClass} disabled={saving}>
                <option value="">Selecione...</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>Tipo</label>
              <select value={form.asset_type} onChange={e => handleChange("asset_type", e.target.value)} className={inputClass} disabled={saving}>
                {ASSET_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select value={form.status} onChange={e => handleChange("status", e.target.value)} className={inputClass} disabled={saving}>
                {STATUS_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>Sistema Operacional</label>
              <input value={form.operating_system} onChange={e => handleChange("operating_system", e.target.value)} className={inputClass} placeholder="Windows Server 2022" disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>IP Local</label>
              <input value={form.ip_local} onChange={e => handleChange("ip_local", e.target.value)} className={inputClass} placeholder="192.168.1.10" disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Fabricante</label>
              <input value={form.manufacturer} onChange={e => handleChange("manufacturer", e.target.value)} className={inputClass} placeholder="Dell" disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Modelo</label>
              <input value={form.model} onChange={e => handleChange("model", e.target.value)} className={inputClass} placeholder="PowerEdge R650" disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Número de Série</label>
              <input value={form.serial_number} onChange={e => handleChange("serial_number", e.target.value)} className={inputClass} disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Processador</label>
              <input value={form.cpu} onChange={e => handleChange("cpu", e.target.value)} className={inputClass} placeholder="Intel Xeon Silver" disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>RAM</label>
              <input value={form.ram} onChange={e => handleChange("ram", e.target.value)} className={inputClass} placeholder="32 GB" disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Armazenamento</label>
              <input value={form.disk} onChange={e => handleChange("disk", e.target.value)} className={inputClass} placeholder="2x 480GB SSD" disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Localização</label>
              <input value={form.location} onChange={e => handleChange("location", e.target.value)} className={inputClass} placeholder="Sala de TI" disabled={saving} />
            </div>
            <div>
              <label className={labelClass}>Garantia expira em</label>
              <input type="date" value={form.warranty_expiration} onChange={e => handleChange("warranty_expiration", e.target.value)} className={inputClass} disabled={saving} />
            </div>
          </div>

          {/* Vinculação de usuário */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
            <div>
              <label className={labelClass + " flex items-center gap-1"}><User className="w-3 h-3" /> Usuário Windows (agente)</label>
              <input value={form.logged_in_user} onChange={e => handleChange("logged_in_user", e.target.value)} className={inputClass} placeholder="Coletado automaticamente pelo agente" disabled={saving} />
            </div>
            <div>
              <label className={labelClass + " flex items-center gap-1"}><Link2 className="w-3 h-3" /> Vincular usuário do painel</label>
              <select value={form.linked_user_email} onChange={e => handleChange("linked_user_email", e.target.value)} className={inputClass} disabled={saving}>
                <option value="">Nenhum usuário vinculado</option>
                {users.map(u => <option key={u.id} value={u.email}>{u.full_name || u.email} — {u.email}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Observações</label>
            <textarea value={form.notes} onChange={e => handleChange("notes", e.target.value)} rows={3} className={`${inputClass} resize-none`} disabled={saving} />
          </div>
        </form>
        <div className="flex justify-end gap-2 p-5 border-t border-border shrink-0">
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 text-sm rounded-md border border-border text-foreground/70 hover:bg-secondary transition-colors disabled:opacity-50">Cancelar</button>
          <button type="submit" onClick={handleSubmit} disabled={saving} className="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {asset ? "Salvar" : "Cadastrar"}
          </button>
        </div>
      </div>
    </div>
  );
}