import React, { useState, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { generateNextTag, previewNextTags } from "@/utils/patrimonioTag";
import { Wand2, Loader2, Copy } from "lucide-react";

const selectClass = "mt-1 w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

export default function PatrimonioTagGenerator({ open, onOpenChange, clients, items, onUseTag, canConfigure, onConfigSaved }) {
  const { toast } = useToast();
  const [clientId, setClientId] = useState("");
  const [prefix, setPrefix] = useState("");
  const [digits, setDigits] = useState(4);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const first = clients[0]?.id || "";
    setClientId(first);
  }, [open, clients]);

  useEffect(() => {
    const c = clients.find((x) => x.id === clientId);
    setPrefix(c?.patrimony_prefix || "");
    setDigits(Number(c?.patrimony_digits) || 4);
  }, [clientId, clients]);

  const nextTag = useMemo(
    () => (clientId ? generateNextTag(items, clientId, prefix, digits) : ""),
    [items, clientId, prefix, digits]
  );

  const preview = useMemo(
    () => (clientId ? previewNextTags(items, clientId, prefix, digits, 3) : []),
    [items, clientId, prefix, digits]
  );

  const saveConfig = async () => {
    const cleanPrefix = (prefix || "").trim().toUpperCase();
    if (!clientId) return;
    setSaving(true);
    try {
      await base44.entities.Client.update(clientId, {
        patrimony_prefix: cleanPrefix,
        patrimony_digits: Number(digits) || 4,
      });
      onConfigSaved?.();
      toast({ title: "Configuração salva", description: `Padrão: ${cleanPrefix || "(sem prefixo)"} + ${digits} dígitos` });
    } catch (err) {
      toast({ title: "Erro ao salvar", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleUse = () => {
    if (!nextTag) return;
    onUseTag?.(clientId, nextTag);
    onOpenChange(false);
  };

  const copyTag = async () => {
    if (!nextTag) return;
    try {
      await navigator.clipboard.writeText(nextTag);
      toast({ title: "Etiqueta copiada", description: nextTag });
    } catch {
      toast({ title: "Não foi possível copiar", variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Wand2 className="w-5 h-5 text-primary" /> Gerar etiqueta de patrimônio</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {clients.length > 1 && (
            <div>
              <Label>Empresa</Label>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className={selectClass}>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Prefixo (letras)</Label>
              <Input value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} placeholder="Ex: SRV" maxLength={6} />
            </div>
            <div>
              <Label>Dígitos</Label>
              <Input type="number" min={1} max={8} value={digits} onChange={(e) => setDigits(Number(e.target.value) || 4)} />
            </div>
          </div>

          <div className="rounded-md border bg-secondary/40 p-3">
            <div className="text-xs text-foreground/60 mb-1">Próxima etiqueta gerada</div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-mono font-bold text-foreground">{nextTag || "—"}</span>
              <Button variant="ghost" size="sm" onClick={copyTag} disabled={!nextTag}><Copy className="w-4 h-4" /></Button>
            </div>
            {preview.length > 0 && (
              <div className="mt-2 text-[11px] text-foreground/50 font-mono">Próximas: {preview.join(" · ")}</div>
            )}
            <div className="mt-2 text-[11px] text-foreground/40">
              A sequência é calculada sobre os itens já cadastrados da empresa.
            </div>
          </div>

          {canConfigure && (
            <Button variant="outline" className="w-full" onClick={saveConfig} disabled={saving || !clientId}>
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
              Salvar padrão da empresa
            </Button>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
          {canConfigure && (
            <Button onClick={handleUse} disabled={!nextTag}>
              <Wand2 className="w-4 h-4 mr-1" /> Usar em novo item
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}