import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FlaskConical, Loader2, Trash2, Database, CheckCircle2, AlertTriangle, Zap, RefreshCw } from "lucide-react";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { toast } from "@/components/ui/use-toast";

const DEFAULT_CONFIG = {
  clients: 5,
  assetsPerClient: 2,
  storageConns: 3,
  backupJobs: 3,
  tickets: 5,
  agendaCards: 5,
};

const CONFIG_FIELDS = [
  { key: "clients", label: "Empresas (clientes)", min: 1, max: 20 },
  { key: "assetsPerClient", label: "Ativos por empresa", min: 0, max: 15 },
  { key: "storageConns", label: "Conexões de storage", min: 0, max: 6 },
  { key: "backupJobs", label: "Jobs de backup", min: 0, max: 10 },
  { key: "tickets", label: "Chamados", min: 0, max: 20 },
  { key: "agendaCards", label: "Cartões de agenda", min: 0, max: 15 },
];

const ENTITY_LABELS = {
  Client: "Empresas", Asset: "Ativos", BackupJob: "Jobs de backup", BackupHistory: "Histórico de backup",
  SupportTicket: "Chamados", StorageConnection: "Storages", SaaSSource: "Fontes SaaS",
  AgendaCard: "Cartões de agenda", MonitoringAlert: "Alertas", CredentialVault: "Credenciais do cofre",
};

export default function DemoControlPanel({ open, onOpenChange }) {
  const { demoMode, enable, disable } = useDemoMode();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [autoSimulate, setAutoSimulate] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("manageDemoData", { action: "status" });
      setStatus(res.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (open) loadStatus(); }, [open, loadStatus]);

  // Auto-simulate activity every 45 seconds when enabled and demo is active
  useEffect(() => {
    if (!open || !autoSimulate || !demoMode) return;
    const interval = setInterval(async () => {
      try {
        await base44.functions.invoke("manageDemoData", { action: "simulate" });
        await loadStatus();
      } catch (err) { console.error(err); }
    }, 45000);
    return () => clearInterval(interval);
  }, [open, autoSimulate, demoMode, loadStatus]);

  const handleSeed = async () => {
    if (!confirm("Isso vai criar dados de demonstração com as quantidades informadas. Continuar?")) return;
    setSeeding(true);
    try {
      const res = await base44.functions.invoke("manageDemoData", { action: "seed", config });
      if (res.data?.error) throw new Error(res.data.error);
      const c = res.data?.created || {};
      toast({
        title: "Dados demo criados!",
        description: `${c.total || 0} registros: ${c.clients || 0} empresas, ${c.assets || 0} ativos, ${c.jobs || 0} backups, ${c.tickets || 0} chamados, ${c.agenda || 0} cartões, ${c.alerts || 0} alertas, ${c.credentials || 0} credenciais.`,
      });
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
      toast({ title: "Dados demo resetados", description: "Todos os registros de demonstração foram removidos." });
      await loadStatus();
    } catch (err) {
      toast({ title: "Erro ao resetar", description: err.message, variant: "destructive" });
    } finally { setResetting(false); }
  };

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const res = await base44.functions.invoke("manageDemoData", { action: "simulate" });
      if (res.data?.error) throw new Error(res.data.error);
      const r = res.data?.result || {};
      toast({
        title: "Atividade simulada!",
        description: `${r.updated_assets || 0} ativos atualizados, ${r.new_history || 0} backups, ${r.new_alerts || 0} novos alertas, ${r.alert_resolved || 0} resolvidos, ${r.updated_cards || 0} cartões.`,
      });
      await loadStatus();
    } catch (err) {
      toast({ title: "Erro ao simular", description: err.message, variant: "destructive" });
    } finally { setSimulating(false); }
  };

  const hasData = status?.has_demo_data;
  const canSimulate = hasData && demoMode;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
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
                    <span className="text-foreground/60">{ENTITY_LABELS[entity] || entity}</span>
                    <span className={`font-mono-tech text-xs ${count > 0 ? "text-foreground/80" : "text-foreground/30"}`}>{count}</span>
                  </div>
                ))}
                {hasData ? (
                  <div className="flex items-center gap-1.5 text-xs text-green-600 pt-2 border-t border-border mt-2">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Dados demo presentes
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs text-amber-600 pt-2 border-t border-border mt-2">
                    <AlertTriangle className="w-3.5 h-3.5" /> Nenhum dado demo ainda — configure abaixo e clique em "Criar"
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-foreground/50 text-center py-2">Erro ao carregar status.</p>
            )}
          </div>

          {/* Configuração de quantidades */}
          <div className="rounded-lg border border-border p-4 bg-card">
            <p className="text-sm font-bold text-foreground mb-3">Configurar quantidades</p>
            <div className="grid grid-cols-2 gap-3">
              {CONFIG_FIELDS.map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-semibold text-foreground/65 mb-1">{field.label}</label>
                  <input
                    type="number"
                    min={field.min}
                    max={field.max}
                    value={config[field.key]}
                    onChange={(e) => setConfig((c) => ({ ...c, [field.key]: Math.max(field.min, Math.min(field.max, Number(e.target.value) || 0)) }))}
                    className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    disabled={seeding}
                  />
                </div>
              ))}
            </div>
            <Button onClick={handleSeed} disabled={seeding} className="w-full mt-4">
              {seeding ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Database className="w-4 h-4 mr-1.5" />}
              {seeding ? "Criando..." : "Criar dados demo"}
            </Button>
          </div>

          {/* Simulação de atividade ao vivo */}
          {canSimulate && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <p className="text-sm font-bold text-foreground">Simular atividade ao vivo</p>
              </div>
              <p className="text-xs text-foreground/55 mb-3">
                Gera atividade fictícia em tempo real: atualiza CPU/memória dos ativos, cria backups recentes, resolve/cria alertas e move cartões da agenda.
              </p>
              <div className="flex gap-2">
                <Button onClick={handleSimulate} disabled={simulating} size="sm" className="flex-1">
                  {simulating ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1.5" />}
                  {simulating ? "Simulando..." : "Simular agora"}
                </Button>
              </div>
              <label className="flex items-center gap-2 mt-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSimulate}
                  onChange={(e) => setAutoSimulate(e.target.checked)}
                  className="rounded border-border"
                />
                <span className="text-xs text-foreground/70">Atualização automática a cada 45s (durante a apresentação)</span>
              </label>
            </div>
          )}

          {/* Reset */}
          <div>
            <Button onClick={handleReset} disabled={resetting || !hasData} variant="outline" className="w-full border-destructive/30 text-destructive hover:bg-destructive/5">
              {resetting ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Trash2 className="w-4 h-4 mr-1.5" />}
              {resetting ? "Removendo..." : "Resetar todos os dados demo"}
            </Button>
          </div>

          <div className="rounded-lg bg-primary/5 p-3 text-xs text-foreground/60">
            <p className="font-semibold text-primary mb-1">Como funciona</p>
            <ul className="space-y-1 list-disc list-inside">
              <li>Dados demo têm flag <code className="text-primary">is_demo</code> e são isolados da produção</li>
              <li>No modo demo, o app mostra apenas dados de teste fictícios</li>
              <li>Use "Simular atividade" para dar vida à demonstração (ativos, backups e alertas em tempo real)</li>
              <li>"Resetar" remove todos os registros demo sem afetar produção</li>
            </ul>
          </div>
        </div>

        <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full">Fechar</Button>
      </DialogContent>
    </Dialog>
  );
}