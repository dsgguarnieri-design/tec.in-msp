import React, { useCallback, useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import {
  AlertTriangle,
  Bell,
  Bot,
  ChevronDown,
  ChevronUp,
  Clock3,
  Loader2,
  Play,
  Save,
  TicketCheck,
} from "lucide-react";

const RULE_ORDER = [
  "cpu_high",
  "memory_high",
  "disk_high",
  "agent_offline",
  "antivirus_risk",
  "backup_failure",
  "remote_task_failure",
  "agent_outdated",
];

const RULE_META = {
  cpu_high: { threshold: "Uso máximo (%)", duration: "Persistência (min)" },
  memory_high: { threshold: "Uso máximo (%)", duration: "Persistência (min)" },
  disk_high: { threshold: "Uso máximo (%)", duration: "Persistência (min)" },
  agent_offline: { threshold: "Sem comunicação (min)", duration: "Espera adicional (min)" },
  antivirus_risk: { threshold: "Nível mínimo", duration: "Persistência (min)" },
  backup_failure: { threshold: "Quantidade mínima", duration: "Persistência (min)" },
  remote_task_failure: { threshold: "Falhas em 1 hora", duration: "Persistência (min)" },
  agent_outdated: { threshold: "Versões abaixo", duration: "Persistência (min)" },
};

export default function AlertAutomationPanel({ compact = false }) {
  const [rules, setRules] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [expanded, setExpanded] = useState(!compact);

  const loadData = useCallback(async () => {
    try {
      let [ruleList, alertList] = await Promise.all([
        base44.entities.AlertAutomationRule.list("rule_key", 100).catch(() => []),
        base44.entities.MonitoringAlert.list("-updated_date", 200).catch(() => []),
      ]);
      if (ruleList.length === 0) {
        await base44.functions.invoke("evaluateMonitoringAlerts", { mode: "seed_only" });
        ruleList = await base44.entities.AlertAutomationRule.list("rule_key", 100);
      }
      const order = new Map(RULE_ORDER.map((key, index) => [key, index]));
      setRules([...ruleList].sort((a, b) => (order.get(a.rule_key) ?? 99) - (order.get(b.rule_key) ?? 99)));
      setAlerts(alertList);
    } catch (error) {
      toast({
        title: "Automação indisponível",
        description: error.message || "Publique as novas entidades e a função no Base44.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeAlerts = useMemo(
    () => alerts.filter((alert) => alert.status === "triggered"),
    [alerts]
  );

  const updateRule = (id, field, value) => {
    setRules((current) => current.map((rule) => (
      rule.id === id ? { ...rule, [field]: value } : rule
    )));
  };

  const saveRules = async () => {
    setSaving(true);
    try {
      await Promise.all(rules.map((rule) => base44.entities.AlertAutomationRule.update(rule.id, {
        enabled: rule.enabled !== false,
        action: rule.action || "open_ticket",
        priority: rule.priority || "Média",
        threshold: Number(rule.threshold) || 0,
        duration_minutes: Math.max(0, Number(rule.duration_minutes) || 0),
        cooldown_hours: Math.max(1, Number(rule.cooldown_hours) || 24),
        auto_resolve: rule.auto_resolve === true,
      })));
      toast({ title: "Regras salvas", description: "A próxima análise já utilizará os novos limites." });
    } catch (error) {
      toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const runAnalysis = async () => {
    setRunning(true);
    try {
      const response = await base44.functions.invoke("evaluateMonitoringAlerts", {});
      if (!response.data?.success) throw new Error(response.data?.error || "Falha na análise");
      const { tickets_created: tickets = 0, triggered = 0, resolved = 0 } = response.data;
      toast({
        title: "Análise concluída",
        description: `${triggered} alerta(s) disparado(s), ${tickets} chamado(s) criado(s) e ${resolved} normalizado(s).`,
      });
      await loadData();
    } catch (error) {
      toast({ title: "Erro na análise", description: error.message, variant: "destructive" });
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="mb-4 overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
            <Bot className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-foreground">Automação de Alertas</h2>
              {activeAlerts.length > 0 && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950/50 dark:text-red-300">
                  {activeAlerts.length} ativo(s)
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-foreground/50">
              Análise proativa, deduplicação e chamados automáticos. Notificações exclusivas para administradores.
            </p>
          </div>
          {expanded ? <ChevronUp className="h-4 w-4 shrink-0 text-foreground/40" /> : <ChevronDown className="h-4 w-4 shrink-0 text-foreground/40" />}
        </button>
        <button
          type="button"
          onClick={runAnalysis}
          disabled={running || loading}
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
        >
          {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
          Analisar agora
        </button>
      </div>

      {expanded && (
        <div className="border-t border-border p-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-foreground/50">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando regras...
            </div>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3">
                  <Clock3 className="h-4 w-4 text-blue-600" />
                  <div><div className="text-xs text-foreground/50">Execução</div><div className="text-sm font-semibold">A cada 5 minutos</div></div>
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3">
                  <Bell className="h-4 w-4 text-blue-600" />
                  <div><div className="text-xs text-foreground/50">Notificações</div><div className="text-sm font-semibold">Somente administradores</div></div>
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-secondary/50 p-3">
                  <TicketCheck className="h-4 w-4 text-blue-600" />
                  <div><div className="text-xs text-foreground/50">Antirrepetição</div><div className="text-sm font-semibold">Ativa por regra e ativo</div></div>
                </div>
              </div>

              <div className="space-y-3">
                {rules.map((rule) => {
                  const meta = RULE_META[rule.rule_key] || { threshold: "Limite", duration: "Persistência (min)" };
                  return (
                    <div key={rule.id} className={`rounded-lg border p-3 transition-colors ${rule.enabled !== false ? "border-border" : "border-border/50 bg-secondary/20 opacity-70"}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <AlertTriangle className={`h-4 w-4 ${rule.priority === "Crítica" ? "text-red-600" : rule.priority === "Alta" ? "text-amber-600" : "text-blue-600"}`} />
                            <h3 className="text-sm font-semibold text-foreground">{rule.name}</h3>
                          </div>
                          <p className="mt-1 text-xs text-foreground/50">{rule.description}</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={rule.enabled !== false}
                          onClick={() => updateRule(rule.id, "enabled", rule.enabled === false)}
                          className={`relative h-6 w-11 rounded-full transition-colors ${rule.enabled !== false ? "bg-blue-600" : "bg-foreground/20"}`}
                        >
                          <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-transform ${rule.enabled !== false ? "left-6" : "left-1"}`} />
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-6">
                        <label className="space-y-1 text-[11px] text-foreground/50">
                          <span>Ação</span>
                          <select value={rule.action || "open_ticket"} onChange={(event) => updateRule(rule.id, "action", event.target.value)} className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground">
                            <option value="open_ticket">Abrir chamado</option>
                            <option value="notify_only">Somente notificar</option>
                          </select>
                        </label>
                        <label className="space-y-1 text-[11px] text-foreground/50">
                          <span>Prioridade</span>
                          <select value={rule.priority || "Média"} onChange={(event) => updateRule(rule.id, "priority", event.target.value)} className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground">
                            <option>Baixa</option><option>Média</option><option>Alta</option><option>Crítica</option>
                          </select>
                        </label>
                        <label className="space-y-1 text-[11px] text-foreground/50">
                          <span>{meta.threshold}</span>
                          <input type="number" min="0" value={rule.threshold ?? 0} onChange={(event) => updateRule(rule.id, "threshold", event.target.value)} className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground" />
                        </label>
                        <label className="space-y-1 text-[11px] text-foreground/50">
                          <span>{meta.duration}</span>
                          <input type="number" min="0" value={rule.duration_minutes ?? 0} onChange={(event) => updateRule(rule.id, "duration_minutes", event.target.value)} className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground" />
                        </label>
                        <label className="space-y-1 text-[11px] text-foreground/50">
                          <span>Repetir após (h)</span>
                          <input type="number" min="1" value={rule.cooldown_hours ?? 24} onChange={(event) => updateRule(rule.id, "cooldown_hours", event.target.value)} className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground" />
                        </label>
                        <label className="flex items-end gap-2 pb-1 text-xs text-foreground/60">
                          <input type="checkbox" checked={rule.auto_resolve === true} onChange={(event) => updateRule(rule.id, "auto_resolve", event.target.checked)} className="h-4 w-4 accent-blue-600" />
                          Resolver ao normalizar
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={saveRules}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary/90 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Salvar regras
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
