import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Users, Trash2, Building2, Globe, Palette } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function PartnerPanel({ partners, onDataChange }) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);

  const handleDelete = async (id) => {
    if (!confirm("Remover este parceiro?")) return;
    try {
      await base44.entities.Partner.delete(id);
      toast({ title: "Parceiro removido" });
      onDataChange();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <Users className="w-5 h-5" /> Parceiros White-Label
        </h2>
        <Button onClick={() => setShowAdd(true)} size="sm">
          <Plus className="w-4 h-4 mr-1" /> Novo Parceiro
        </Button>
      </div>

      {partners.length === 0 ? (
        <div className="text-center py-12 text-foreground/40">
          <Building2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Nenhum parceiro cadastrado.</p>
          <p className="text-xs mt-1">Parceiros podem revender o Sentix Vault com sua própria marca.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {partners.map(p => (
            <div key={p.id} className="bg-white rounded-lg border border-border p-4">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                  {p.logo_url ? (
                    <img src={p.logo_url} alt={p.name} className="w-10 h-10 rounded object-contain" />
                  ) : (
                    <div className="w-10 h-10 rounded flex items-center justify-center" style={{ backgroundColor: p.primary_color || "#1e3a50" }}>
                      <Building2 className="w-5 h-5 text-white" />
                    </div>
                  )}
                  <div>
                    <p className="font-medium text-foreground text-sm">{p.name}</p>
                    <p className="text-xs text-foreground/40">{p.company || "—"}</p>
                  </div>
                </div>
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full uppercase ${p.status === "active" ? "text-green-600 bg-green-50" : "text-red-600 bg-red-50"}`}>
                  {p.status}
                </span>
              </div>
              <div className="space-y-1 text-xs text-foreground/50">
                {p.email && <p>📧 {p.email}</p>}
                {p.subdomain && <p className="flex items-center gap-1"><Globe className="w-3 h-3" /> {p.subdomain}</p>}
                <p className="flex items-center gap-1"><Palette className="w-3 h-3" /> {p.primary_color} / {p.accent_color}</p>
                <p>Storage: {p.storage_used_gb || 0} / {p.storage_quota_gb || 0} GB</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => handleDelete(p.id)} className="text-destructive mt-2 w-full">
                <Trash2 className="w-3.5 h-3.5 mr-1" /> Remover
              </Button>
            </div>
          ))}
        </div>
      )}

      <AddPartnerDialog open={showAdd} onOpenChange={setShowAdd} onCreated={onDataChange} />
    </div>
  );
}

function AddPartnerDialog({ open, onOpenChange, onCreated }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "", company: "", email: "", phone: "",
    logo_url: "", primary_color: "#1e3a50", accent_color: "#e64729",
    subdomain: "", storage_quota_gb: 100, notes: "",
  });

  const handleSubmit = async () => {
    if (!form.name) return;
    setLoading(true);
    setError("");
    try {
      await base44.entities.Partner.create({
        ...form,
        storage_quota_gb: Number(form.storage_quota_gb),
        status: "active",
      });
      onCreated();
      onOpenChange(false);
      setForm({ name: "", company: "", email: "", phone: "", logo_url: "", primary_color: "#1e3a50", accent_color: "#e64729", subdomain: "", storage_quota_gb: 100, notes: "" });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Novo Parceiro White-Label</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Nome do Parceiro *</Label>
            <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ex: Tech Solutions" />
          </div>
          <div>
            <Label>Empresa</Label>
            <Input value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>E-mail</Label>
              <Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <Label>Telefone</Label>
              <Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>URL do Logo</Label>
            <Input value={form.logo_url} onChange={e => setForm({ ...form, logo_url: e.target.value })} placeholder="https://..." />
          </div>
          <div>
            <Label>Subdomínio</Label>
            <Input value={form.subdomain} onChange={e => setForm({ ...form, subdomain: e.target.value })} placeholder="techsolutions" />
            <p className="text-xs text-foreground/40 mt-1">Painel: techsolutions.sentix.com</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Cor Primária</Label>
              <div className="flex items-center gap-2">
                <input type="color" value={form.primary_color} onChange={e => setForm({ ...form, primary_color: e.target.value })} className="w-8 h-8 rounded border border-border" />
                <Input value={form.primary_color} onChange={e => setForm({ ...form, primary_color: e.target.value })} className="flex-1" />
              </div>
            </div>
            <div>
              <Label>Cor de Destaque</Label>
              <div className="flex items-center gap-2">
                <input type="color" value={form.accent_color} onChange={e => setForm({ ...form, accent_color: e.target.value })} className="w-8 h-8 rounded border border-border" />
                <Input value={form.accent_color} onChange={e => setForm({ ...form, accent_color: e.target.value })} className="flex-1" />
              </div>
            </div>
          </div>
          <div>
            <Label>Cota de Storage (GB)</Label>
            <Input type="number" value={form.storage_quota_gb} onChange={e => setForm({ ...form, storage_quota_gb: e.target.value })} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={loading || !form.name}>
            {loading ? "Criando..." : "Criar Parceiro"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}