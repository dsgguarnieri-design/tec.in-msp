import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { Clock3, Loader2, Pencil, Play, Plus, ShieldCheck, Trash2, X } from "lucide-react";

const DAYS = [
  ["monday", "Seg"], ["tuesday", "Ter"], ["wednesday", "Qua"], ["thursday", "Qui"],
  ["friday", "Sex"], ["saturday", "Sáb"], ["sunday", "Dom"],
];

const DEFAULT_FORM = {
  name: "",
  client_id: "",
  enabled: true,
  target_mode: "client",
  asset_ids: [],
  days_of_week: ["saturday"],
  maintenance_start: "22:00",
  maintenance_end: "04:00",
  timezone: "America/Sao_Paulo",
  update_windows: true,
  update_software: true,
  execution_mode: "scan_only",
  rollout_mode: "pilot_then_all",
  pilot_asset_ids: [],
  pilot_delay_hours: 24,
};

const STATUS = {
  never: ["Nunca executada", "bg-slate-100 text-slate-600"],
  running: ["Em execução", "bg-blue-100 text-blue-700"],
  success: ["Concluída", "bg-green-100 text-green-700"],
  failed: ["Falhou", "bg-red-100 text-red-700"],
  blocked: ["Expansão bloqueada", "bg-amber-100 text-amber-700"],
};

const TASK_LABELS = {
  windows_update_scan: "Verificação do Windows",
  windows_update: "Atualização do Windows",
  software_update_scan: "Verificação de softwares",
  software_update_install: "Atualização de softwares",
};

const TASK_STATUS = {
  pending: "Pendente",
  completed: "Concluída",
  failed: "Falhou",
};

export default function PatchPolicyManager({ assets, clients, onClose }) {
  const { user } = useAuth();
  const [policies, setPolicies] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(DEFAULT_FORM);

  const load = async () => {
    try {
      const [policyList, taskList] = await Promise.all([
        base44.entities.PatchPolicy.list("-created_date", 200),
        base44.entities.AssetTask.list("-created_date", 300),
      ]);
      setPolicies(policyList || []);
      setHistory((taskList || []).filter(task => task.patch_policy_id));
    } catch (error) {
      toast({ title: "Erro ao carregar políticas", description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const unsubPolicy = base44.entities.PatchPolicy.subscribe(load);
    const unsubTask = base44.entities.AssetTask.subscribe(load);
    return () => { unsubPolicy(); unsubTask(); };
  }, []);

  const clientAssets = useMemo(() => assets.filter(asset =>
    asset.client_id === form.client_id && String(asset.operating_system || "").toLowerCase().includes("windows")
  ), [assets, form.client_id]);

  const eligibleAssets = form.target_mode === "selected_assets"
    ? clientAssets.filter(asset => form.asset_ids.includes(asset.id))
    : clientAssets;

  const patchStats = useMemo(() => {
    const latestCompletedByAsset = new Map();
    history.forEach(task => {
      const assetKey = task.asset_id || task.hostname;
      if (task.status === "completed" && assetKey && !latestCompletedByAsset.has(assetKey)) latestCompletedByAsset.set(assetKey, task);
    });
    return {
      pending: history.filter(task => task.status === "pending").length,
      completed: history.filter(task => task.status === "completed").length,
      failed: history.filter(task => task.status === "failed").length,
      reboot: [...latestCompletedByAsset.values()].filter(task => task.result?.reboot_required).length,
    };
  }, [history]);

  const openNew = () => {
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setShowForm(true);
  };

  const openEdit = (policy) => {
    setEditingId(policy.id);
    setForm({ ...DEFAULT_FORM, ...policy, asset_ids: policy.asset_ids || [], pilot_asset_ids: policy.pilot_asset_ids || [], days_of_week: policy.days_of_week || [] });
    setShowForm(true);
  };

  const toggleArray = (field, value) => {
    setForm(current => ({
      ...current,
      [field]: current[field].includes(value) ? current[field].filter(item => item !== value) : [...current[field], value],
    }));
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || !form.client_id) {
      toast({ title: "Preencha o nome e a empresa", variant: "destructive" });
      return;
    }
    if (!form.days_of_week.length || (!form.update_windows && !form.update_software)) {
      toast({ title: "Selecione ao menos um dia e um tipo de atualização", variant: "destructive" });
      return;
    }
    if (form.target_mode === "selected_assets" && !form.asset_ids.length) {
      toast({ title: "Selecione ao menos um ativo", variant: "destructive" });
      return;
    }
    if (form.rollout_mode === "pilot_then_all" && !form.pilot_asset_ids.length) {
      toast({ title: "Selecione ao menos um ativo piloto", variant: "destructive" });
      return;
    }

    const validAssetIds = new Set(clientAssets.map(asset => asset.id));
    const targetIds = form.target_mode === "selected_assets" ? form.asset_ids.filter(id => validAssetIds.has(id)) : [];
    const eligibleIds = new Set(form.target_mode === "selected_assets" ? targetIds : [...validAssetIds]);
    const pilotIds = form.pilot_asset_ids.filter(id => eligibleIds.has(id));
    if (form.rollout_mode === "pilot_then_all" && !pilotIds.length) {
      toast({ title: "O grupo piloto precisa fazer parte dos alvos da política", variant: "destructive" });
      return;
    }
    const payload = {
      name: form.name.trim(), client_id: form.client_id, enabled: form.enabled,
      target_mode: form.target_mode, asset_ids: targetIds, days_of_week: form.days_of_week,
      maintenance_start: form.maintenance_start, maintenance_end: form.maintenance_end,
      timezone: "America/Sao_Paulo", update_windows: form.update_windows,
      update_software: form.update_software, execution_mode: form.execution_mode,
      rollout_mode: form.rollout_mode,
      pilot_asset_ids: form.rollout_mode === "pilot_then_all" ? pilotIds : [],
      pilot_delay_hours: Math.min(168, Math.max(1, Number(form.pilot_delay_hours || 24))),
    };

    setSaving(true);
    try {
      if (editingId) await base44.entities.PatchPolicy.update(editingId, payload);
      else await base44.entities.PatchPolicy.create({ ...payload, created_by: user?.email || "" });
      toast({ title: editingId ? "Política atualizada" : "Política criada" });
      setShowForm(false);
      setEditingId(null);
      await load();
    } catch (error) {
      toast({ title: "Erro ao salvar política", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const executeNow = async (policy) => {
    if (!window.confirm(`Executar agora a política “${policy.name}”? A reinicialização automática permanecerá desabilitada.`)) return;
    setRunningId(policy.id);
    try {
      const response = await base44.functions.invoke("dispatchPatchPolicies", { policy_id: policy.id, force: true });
      if (!response.data?.success) throw new Error(response.data?.error || "Não foi possível iniciar a política");
      const detail = response.data?.details?.[0];
      if (detail?.error) throw new Error(detail.error);
      toast({ title: "Política iniciada", description: detail?.state || "Tarefas enviadas aos agentes." });
      await load();
    } catch (error) {
      toast({ title: "Erro ao executar política", description: error.message, variant: "destructive" });
    } finally {
      setRunningId(null);
    }
  };

  const remove = async (policy) => {
    if (["pilot_running", "full_running"].includes(policy.rollout_stage)) return;
    if (!window.confirm(`Excluir a política “${policy.name}”?`)) return;
    await base44.entities.PatchPolicy.delete(policy.id);
    toast({ title: "Política excluída" });
    load();
  };

  return (
    <div className="fixed inset-0 z-[90] bg-black/45 p-2 md:p-6 flex items-center justify-center">
      <div className="w-full max-w-6xl max-h-[96vh] overflow-hidden rounded-xl border border-border bg-card shadow-2xl flex flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-5 h-5 text-primary shrink-0" />
            <div className="min-w-0">
              <h2 className="font-heading font-bold text-foreground truncate">Políticas de atualização</h2>
              <p className="text-xs text-foreground/50">Janelas de manutenção e implantação gradual por empresa</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-md hover:bg-secondary" aria-label="Fechar"><X className="w-4 h-4" /></button>
        </header>

        <div className="overflow-y-auto p-3 md:p-5">
          {!showForm && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-3">
                <SummaryCard label="Pendentes" value={patchStats.pending} color="text-amber-600 bg-amber-50" />
                <SummaryCard label="Concluídas" value={patchStats.completed} color="text-green-600 bg-green-50" />
                <SummaryCard label="Falhas" value={patchStats.failed} color="text-red-600 bg-red-50" />
                <SummaryCard label="Reinicializações" value={patchStats.reboot} color="text-blue-600 bg-blue-50" />
              </div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <p className="text-[11px] text-foreground/45">Resumo das últimas 300 tarefas de atualização.</p>
                <button onClick={openNew} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary/90">
                  <Plus className="w-4 h-4" /> Nova política
                </button>
              </div>
              {loading ? <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div> : policies.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-12 text-center text-sm text-foreground/50">Nenhuma política cadastrada.</div>
              ) : (
                <div className="space-y-3">
                  {policies.map(policy => {
                    const policyHistory = history.filter(task => task.patch_policy_id === policy.id).slice(0, 12);
                    const currentRunTasks = policyHistory.filter(task => task.patch_run_id === policy.last_run_key);
                    const pilotApproved = policy.rollout_stage === "pilot_running" && currentRunTasks.length > 0 && currentRunTasks.every(task => task.status === "completed");
                    const [statusLabel, statusClass] = pilotApproved
                      ? ["Piloto aprovado · aguardando expansão", "bg-cyan-100 text-cyan-700"]
                      : STATUS[policy.last_run_status || "never"] || STATUS.never;
                    const active = ["pilot_running", "full_running"].includes(policy.rollout_stage);
                    return (
                      <article key={policy.id} className="rounded-lg border border-border p-3">
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold text-foreground">{policy.name}</h3>
                              <span className={`text-[10px] px-2 py-0.5 rounded-full ${statusClass}`}>{statusLabel}</span>
                              <span className={`text-[10px] px-2 py-0.5 rounded-full ${policy.enabled ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}`}>{policy.enabled ? "Ativa" : "Pausada"}</span>
                            </div>
                            <p className="text-xs text-foreground/55 mt-1">{clients.find(client => client.id === policy.client_id)?.name || "Empresa não encontrada"} · {policy.maintenance_start}–{policy.maintenance_end} · {policy.execution_mode === "install" ? "Instalar" : "Somente verificar"}</p>
                            <p className="text-[11px] text-foreground/45 mt-1">{policy.rollout_mode === "pilot_then_all" ? `Piloto → demais após ${policy.pilot_delay_hours || 24}h` : "Todos os ativos de uma vez"} · {policy.last_dispatched_count || 0} tarefa(s) no último ciclo</p>
                            {policy.last_error && <p className="text-xs text-red-600 mt-2">{policy.last_error}</p>}
                          </div>
                          <div className="flex flex-wrap gap-2 shrink-0">
                            <button onClick={() => base44.entities.PatchPolicy.update(policy.id, { enabled: !policy.enabled }).then(load)} className="px-2.5 py-1.5 rounded-md border border-border text-xs hover:border-primary">{policy.enabled ? "Pausar" : "Ativar"}</button>
                            <button onClick={() => openEdit(policy)} disabled={active} className="p-1.5 rounded-md border border-border hover:text-primary disabled:opacity-40" title="Editar"><Pencil className="w-4 h-4" /></button>
                            <button onClick={() => executeNow(policy)} disabled={active || runningId === policy.id} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-primary text-white text-xs font-semibold disabled:opacity-50">
                              {runningId === policy.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} Executar agora
                            </button>
                            <button onClick={() => remove(policy)} disabled={active} className="p-1.5 rounded-md border border-border text-red-600 hover:bg-red-50 disabled:opacity-40" title="Excluir"><Trash2 className="w-4 h-4" /></button>
                          </div>
                        </div>
                        <details className="mt-3 border-t border-border pt-2">
                          <summary className="cursor-pointer text-xs font-medium text-foreground/60">Histórico recente ({policyHistory.length})</summary>
                          <div className="mt-2 max-h-48 overflow-auto divide-y divide-border rounded-md border border-border">
                            {policyHistory.length === 0 ? <p className="p-3 text-xs text-foreground/40">Ainda não há tarefas.</p> : policyHistory.map(task => (
                              <div key={task.id} className="grid grid-cols-2 md:grid-cols-6 gap-1 px-2 py-1.5 text-[11px]">
                                <span className="font-medium truncate">{task.hostname}</span>
                                <span>{TASK_LABELS[task.task_type] || task.task_type}</span>
                                <span>{task.deployment_ring === "pilot" ? "Piloto" : "Completo"}</span>
                                <span className={task.status === "failed" ? "text-red-600" : task.status === "completed" ? "text-green-600" : "text-amber-600"}>{TASK_STATUS[task.status] || task.status}</span>
                                <span className={task.result?.reboot_required ? "text-blue-600 font-medium" : "text-foreground/40"}>{task.result?.reboot_required ? "Reiniciar" : task.result?.message || "—"}</span>
                                <span className="text-foreground/40">{task.created_date ? new Date(task.created_date).toLocaleString("pt-BR") : ""}</span>
                              </div>
                            ))}
                          </div>
                        </details>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {showForm && (
            <form onSubmit={save} className="space-y-4">
              <div className="grid md:grid-cols-2 gap-3">
                <label className="text-xs font-medium">Nome da política<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium">Empresa<select value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value, asset_ids: [], pilot_asset_ids: [] })} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Selecione...</option>{clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label>
                <label className="text-xs font-medium">Alvos<select value={form.target_mode} onChange={e => setForm({ ...form, target_mode: e.target.value, asset_ids: [], pilot_asset_ids: [] })} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="client">Todos os ativos Windows da empresa</option><option value="selected_assets">Ativos selecionados</option></select></label>
                <label className="text-xs font-medium">Ação<select value={form.execution_mode} onChange={e => setForm({ ...form, execution_mode: e.target.value })} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="scan_only">Somente verificar</option><option value="install">Instalar automaticamente na janela</option></select></label>
                <label className="text-xs font-medium">Início da janela<input type="time" value={form.maintenance_start} onChange={e => setForm({ ...form, maintenance_start: e.target.value })} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium">Fim da janela<input type="time" value={form.maintenance_end} onChange={e => setForm({ ...form, maintenance_end: e.target.value })} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" /></label>
                <label className="text-xs font-medium">Implantação<select value={form.rollout_mode} onChange={e => setForm({ ...form, rollout_mode: e.target.value, pilot_asset_ids: [] })} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="pilot_then_all">Piloto e depois demais</option><option value="all">Todos de uma vez</option></select></label>
                {form.rollout_mode === "pilot_then_all" && <label className="text-xs font-medium">Intervalo após piloto (horas)<input type="number" min="1" max="168" value={form.pilot_delay_hours} onChange={e => setForm({ ...form, pilot_delay_hours: e.target.value })} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" /></label>}
              </div>

              <fieldset><legend className="text-xs font-medium mb-2">Dias da semana</legend><div className="flex flex-wrap gap-2">{DAYS.map(([value, label]) => <button type="button" key={value} onClick={() => toggleArray("days_of_week", value)} className={`px-3 py-1.5 rounded-md border text-xs ${form.days_of_week.includes(value) ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>{label}</button>)}</div></fieldset>
              <div className="flex flex-wrap gap-4 text-xs"><label className="flex items-center gap-2"><input type="checkbox" checked={form.update_windows} onChange={e => setForm({ ...form, update_windows: e.target.checked })} /> Windows Update</label><label className="flex items-center gap-2"><input type="checkbox" checked={form.update_software} onChange={e => setForm({ ...form, update_software: e.target.checked })} /> Softwares via WinGet</label><label className="flex items-center gap-2"><input type="checkbox" checked={form.enabled} onChange={e => setForm({ ...form, enabled: e.target.checked })} /> Política ativa</label></div>

              {form.target_mode === "selected_assets" && <AssetSelector title="Ativos que receberão a política" assets={clientAssets} selected={form.asset_ids} onToggle={id => toggleArray("asset_ids", id)} />}
              {form.rollout_mode === "pilot_then_all" && <AssetSelector title="Ativos do grupo piloto" assets={eligibleAssets} selected={form.pilot_asset_ids} onToggle={id => toggleArray("pilot_asset_ids", id)} />}

              <div className="rounded-md bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 flex gap-2"><Clock3 className="w-4 h-4 shrink-0" />A política nunca reinicia o equipamento automaticamente. Se o piloto falhar, a expansão para os demais ativos será bloqueada.</div>
              <div className="flex justify-end gap-2 sticky bottom-0 bg-card py-2"><button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-md border border-border text-sm">Cancelar</button><button disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold disabled:opacity-50">{saving && <Loader2 className="w-4 h-4 animate-spin" />}{editingId ? "Salvar alterações" : "Criar política"}</button></div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function AssetSelector({ title, assets, selected, onToggle }) {
  return (
    <fieldset className="rounded-lg border border-border p-3">
      <legend className="px-1 text-xs font-medium">{title}</legend>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
        {assets.length === 0 ? <p className="text-xs text-foreground/40">Nenhum ativo Windows disponível.</p> : assets.map(asset => (
          <label key={asset.id} className="flex items-center gap-2 rounded-md border border-border p-2 text-xs cursor-pointer hover:border-primary">
            <input type="checkbox" checked={selected.includes(asset.id)} onChange={() => onToggle(asset.id)} />
            <span className="truncate">{asset.hostname}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SummaryCard({ label, value, color }) {
  return (
    <div className="rounded-lg border border-border bg-background p-3 flex items-center justify-between gap-2">
      <span className="text-xs text-foreground/55">{label}</span>
      <span className={`min-w-8 rounded-md px-2 py-1 text-center text-sm font-bold ${color}`}>{value}</span>
    </div>
  );
}
