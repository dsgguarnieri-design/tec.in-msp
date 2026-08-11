import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FlaskConical, Loader2, Trash2, Database, CheckCircle2, AlertTriangle } from "lucide-react";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { toast } from "@/components/ui/use-toast";

export default function DemoControlPanel({ open, onOpenChange }) {
  const { demoMode, enable, disable } = useDemoMode();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("manageDemoData", { action: "status" });
      setStatus(res.data);
    } catch (err) {
      console.error(err);
    } finally { setLoading(false); }
  };

  useEffect(() => { if (open) loadStatus(); }, [open]);

  const handleSeed = async () => {
    if (!confirm("Isso vai criar dados de demonstração (clientes, ativos, backups, chamados fictícios). Continuar?")) return;
    setSeeding(true);
    try {
      const res = await base44.functions.invoke("manageDemoData", { action: "seed" });
      if (res.data?.error) throw new Error(res.data.error);
      toast({ title: "Dados demo criados!", description: `${res.data?.created?.total || 0} registros criados.` });
      await loadStatus();
    } catch (err) {
      toast({ title: "Erro ao criar dados demo", description: err.message, variant: "destructive" });
    } finally { setSeeding(false); }
  };

  const handleReset = async () => {
    if (!confirm("Isso vai EXCLUIR TODOS os dados de demonstração. Continuar?")) return;
    setResetting(true);
    try {
      const res = await base44.functions.invoke("manageDemoData", { action: "reset" });
      if (res.data?.error) throw new Error(res.data.error);
      toast({ title: "Dados demo resetados", description: `${res.data?.deleted || 0} registros removidos.` });
      await loadStatus();
    } catch (err) {
      toast({ title: "Erro ao resetar", description: err.message, variant: "destructive" });
    } finally { setResetting(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-amber-500" />
            Modo Demonstração
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Status do modo */}
          <div className={`rounded-lg border p-4 ${demoMode ? "border-amber-500/40 bg-amber-500/5" : "border-border bg-card"}`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-foreground">{demoMode ? "Demo ATIVO" : "Demo inativo"}</p>
                <p className="text-xs text-foreground/50 mt-0.5">
                  {demoMode ? "Mostrando apenas dados de teste. Produção oculta." : "Mostrando dados de produção."}
                </p>
              </div>
              <Button size="sm" variant={demoMode ? "outline" : "default"} onClick={demoMode ? disable : enable}>
                {demoMode ? "Desativar" : "Ativar demo"}
              </Button>
            </div>
          </div>

          {/* Status dos dados */}
          <div className="rounded-lg border border-border p-4 bg-card">
            <div className="flex items-center gap-2 mb-3">
              <Database className="w-4 h-4 text-primary" />
              <p className="text-sm font-bold text-foreground">Dados de demonstração</p>
            </div>
            {loading ? (
              <div className="flex items-center justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-foreground/30" /></div>
            ) : status ? (
              <div className="space-y-1.5 text-sm">
                {status.counts && Object.entries(status.counts).map(([entity, count]) => (
                  <div key={entity} className="flex justify-between items-center">
                    <span className="text-foreground/60">{entity}</span>
                    <span className="font-mono-tech text-xs text-foreground/80">{count}</span>
                  </div>
                ))}
                {status.has_demo_data ? (
                  <div className="flex items-center gap-1.5 text-xs text-green-600 pt-2 border-t border-border mt-2">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Dados demo presentes
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs text-amber-600 pt-2 border-t border-border mt-2">
                    <AlertTriangle className="w-3.5 h-3.5" /> Nenhum dado demo ainda — clique em "Criar dados"
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-foreground/50 text-center py-2">Erro ao carregar status.</p>
            )}
          </div>

          {/* Ações */}
          <div className="flex gap-2">
            <Button onClick={handleSeed} disabled={seeding} className="flex-1">
              {seeding ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Database className="w-4 h-4 mr-1.5" />}
              {seeding ? "Criando..." : "Criar dados demo"}
            </Button>
            <Button onClick={handleReset} disabled={resetting} variant="outline" className="flex-1 border-destructive/30 text-destructive hover:bg-destructive/5">
              {resetting ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1.5" />}
              {resetting ? "Removendo..." : "Resetar dados"}
            </Button>
          </div>

          <div className="rounded-lg bg-primary/5 p-3 text-xs text-foreground/60">
            <p className="font-semibold text-primary mb-1">Como funciona</p>
            <ul className="space-y-1 list-disc list-inside">
              <li>Dados demo têm flag <code className="text-primary">is_demo</code> e são isolados da produção</li>
              <li>No modo demo, o app mostra apenas dados de teste</li>
              <li>"Resetar" remove todos os registros demo sem afetar produção</li>
              <li>Ideal para apresentações e testes sem risco</li>
            </ul>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}