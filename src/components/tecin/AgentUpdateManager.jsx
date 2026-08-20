import React, { useCallback, useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import {
  Activity, AlertTriangle, Clipboard, DownloadCloud, History,
  KeyRound, Loader2, Pause, Play, RefreshCw, RotateCcw, Server, ShieldCheck, X,
} from "lucide-react";

const STATUS = {
  idle: ["Aguardando", "bg-slate-100 text-slate-600"],
  pending: ["Pendente (legado)", "bg-slate-100 text-slate-600"],
  queued: ["Na fila", "bg-blue-100 text-blue-700"],
  downloading: ["Baixando", "bg-blue-100 text-blue-700"],
  verifying: ["Validando pacote", "bg-indigo-100 text-indigo-700"],
  staged: ["Preparado", "bg-indigo-100 text-indigo-700"],
  installing: ["Instalando", "bg-amber-100 text-amber-700"],
  validating: ["Teste de saúde", "bg-amber-100 text-amber-700"],
  succeeded: ["Atualizado", "bg-green-100 text-green-700"],
  failed: ["Falhou", "bg-red-100 text-red-700"],
  rolling_back: ["Revertendo", "bg-orange-100 text-orange-700"],
  rolled_back: ["Versão restaurada", "bg-orange-100 text-orange-700"],
  paused: ["Pausado", "bg-slate-100 text-slate-600"],
};

const CHANNEL = {
  internal: "Interno TEC.IN",
  pilot: "Piloto",
  stable: "Estável",
};

const EMPTY_RELEASE = {
  version: "",
  channel: "internal",
  artifact_url: "",
  sha256: "",
  file_size: "",
  publisher_thumbprint: "",
  rollout_percentage: 0,
  failure_threshold_percentage: 2,
  entry_point: "SentixAgent.exe",
  service_name: "SentixAgent",
  release_notes: "",
  publish: false,
};

async function invoke(payload) {
  const response = await base44.functions.invoke("manageAgentUpdates", payload);
  const data = response?.data || response;
  if (!data?.success) throw new Error(data?.error || "Operação não concluída");
  return data;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("pt-BR");
}

export default function AgentUpdateManager({ clients, onClose }) {
  const [tab, setTab] = useState("fleet");
  const [data, setData] = useState({ assets: [], releases: [], events: [], summary: {} });
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [enrollment, setEnrollment] = useState({ client_id: "", channel: "pilot", max_uses: 1, expires_hours: 24 });
  const [generatedToken, setGeneratedToken] = useState("");
  const [releaseForm, setReleaseForm] = useState(EMPTY_RELEASE);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      setData(await invoke({ action: "dashboard" }));
    } catch (error) {
      if (!quiet) toast({ title: "Falha ao carregar atualizações", description: error.message, variant: "destructive" });
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = window.setInterval(() => {
      if (document.hidden || !navigator.onLine) return;
      load(true);
    }, 60000);
    return () => window.clearInterval(interval);
  }, [load]);

  const clientMap = useMemo(() => Object.fromEntries((clients || []).map(client => [client.id, client.name])), [clients]);
  const filteredAssets = useMemo(() => data.assets.filter(asset => {
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || `${asset.hostname} ${clientMap[asset.client_id] || ""} ${asset.agent_version || ""} ${asset.last_error || ""}`.toLowerCase().includes(term);
    return matchesSearch && (!statusFilter || asset.update_status === statusFilter);
  }), [clientMap, data.assets, search, statusFilter]);

  const runAction = async (key, payload, successMessage) => {
    setActionLoading(key);
    try {
      await invoke(payload);
      toast({ title: successMessage });
      await load(true);
    } catch (error) {
      toast({ title: "Ação não concluída", description: error.message, variant: "destructive" });
    } finally {
      setActionLoading("");
    }
  };

  const generateEnrollment = async () => {
    if (!enrollment.client_id) return toast({ title: "Selecione uma empresa", variant: "destructive" });
    setActionLoading("token");
    try {
      const result = await invoke({ action: "create_enrollment_token", ...enrollment });
      setGeneratedToken(result.enrollment_token);
      toast({ title: "Token de instalação criado", description: "Ele será exibido somente nesta tela." });
    } catch (error) {
      toast({ title: "Não foi possível gerar o token", description: error.message, variant: "destructive" });
    } finally {
      setActionLoading("");
    }
  };

  const createRelease = async event => {
    event.preventDefault();
    setActionLoading("release");
    try {
      await invoke({ action: "create_release", ...releaseForm, file_size: Number(releaseForm.file_size) || 0, rollout_percentage: Number(releaseForm.rollout_percentage) || 0, failure_threshold_percentage: Number(releaseForm.failure_threshold_percentage) || 2 });
      setReleaseForm(EMPTY_RELEASE);
      toast({ title: "Release cadastrado" });
      await load(true);
    } catch (error) {
      toast({ title: "Release não cadastrado", description: error.message, variant: "destructive" });
    } finally {
      setActionLoading("");
    }
  };

  const copyToken = async () => {
    await navigator.clipboard.writeText(generatedToken);
    toast({ title: "Token copiado" });
  };

  const summaryCards = [
    ["Ativos no controle", data.summary.total || 0, Server, "text-slate-700 bg-slate-100"],
    ["Atualizador v5", data.summary.enrolled || 0, ShieldCheck, "text-blue-700 bg-blue-100"],
    ["Atualizando agora", data.summary.active || 0, Activity, "text-amber-700 bg-amber-100"],
    ["Falhas / rollback", data.summary.failed || 0, AlertTriangle, "text-red-700 bg-red-100"],
  ];

  return (
    <div className="fixed inset-0 z-[100] bg-black/45 backdrop-blur-sm flex items-center justify-center p-3 md:p-6">
      <div className="w-full max-w-[1500px] h-[94vh] bg-background border border-border rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <header className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center"><ShieldCheck className="w-5 h-5" /></div>
            <div className="min-w-0">
              <h2 className="font-heading font-bold text-lg text-foreground">Atualizações do Sentix Agent</h2>
              <p className="text-xs text-foreground/50">Implantação gradual, telemetria e rollback por ativo</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => load()} className="p-2 rounded-md border border-border hover:text-primary" title="Atualizar"><RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /></button>
            <button onClick={onClose} className="p-2 rounded-md hover:bg-secondary"><X className="w-5 h-5" /></button>
          </div>
        </header>

        <div className="p-4 border-b border-border grid grid-cols-2 lg:grid-cols-4 gap-3">
          {summaryCards.map(([label, value, Icon, color]) => (
            <div key={label} className="rounded-lg border border-border bg-card px-4 py-3 flex items-center gap-3">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${color}`}><Icon className="w-4 h-4" /></div>
              <div><p className="text-[11px] text-foreground/50">{label}</p><p className="text-xl font-bold">{value}</p></div>
            </div>
          ))}
        </div>

        <nav className="px-4 pt-3 flex items-center gap-2 border-b border-border">
          {[["fleet", "Frota", Server], ["releases", "Releases", DownloadCloud], ["enrollment", "Instalação", KeyRound], ["history", "Histórico", History]].map(([id, label, Icon]) => (
            <button key={id} onClick={() => setTab(id)} className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm border-b-2 ${tab === id ? "border-primary text-primary font-semibold" : "border-transparent text-foreground/55"}`}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
        </nav>

        <main className="flex-1 overflow-auto p-4">
          {loading ? <div className="h-full flex items-center justify-center text-foreground/50"><Loader2 className="w-5 h-5 animate-spin mr-2" />Carregando...</div> : null}

          {!loading && tab === "fleet" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar ativo, empresa, versão ou erro..." className="min-w-[260px] flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm" />
                <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className="rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">Todos os estados</option>{Object.entries(STATUS).map(([value, config]) => <option key={value} value={value}>{config[0]}</option>)}
                </select>
              </div>
              <div className="rounded-lg border border-border overflow-x-auto">
                <table className="w-full text-sm min-w-[1050px]">
                  <thead className="bg-secondary/40 text-xs uppercase text-foreground/55"><tr><th className="text-left p-3">Ativo</th><th className="text-left p-3">Versões</th><th className="text-left p-3">Canal</th><th className="text-left p-3">Atualização</th><th className="text-left p-3">Último evento</th><th className="text-right p-3">Ações</th></tr></thead>
                  <tbody>
                    {filteredAssets.map(asset => {
                      const status = STATUS[asset.update_status] || STATUS.idle;
                      return <tr key={asset.id} className="border-t border-border align-top">
                        <td className="p-3"><div className="font-semibold">{asset.hostname}</div><div className="text-xs text-foreground/45">{clientMap[asset.client_id] || "Empresa não localizada"}</div><div className={`text-[10px] mt-1 ${asset.v5_enrolled ? "text-blue-600" : "text-amber-600"}`}>{asset.v5_enrolled ? `Updater v${asset.updater_version || "—"}` : "Atualizador legado"}</div></td>
                        <td className="p-3 text-xs"><div>Instalada: <strong>v{asset.agent_version || "—"}</strong></div><div>Alvo: <strong>{asset.target_version ? `v${asset.target_version}` : "—"}</strong></div><div className="text-foreground/45">Anterior: {asset.previous_version ? `v${asset.previous_version}` : "—"}</div></td>
                        <td className="p-3"><select value={asset.channel} disabled={!asset.v5_enrolled || actionLoading === `channel-${asset.id}`} onChange={event => runAction(`channel-${asset.id}`, { action: "set_channel", asset_id: asset.id, channel: event.target.value }, "Canal atualizado")} className="rounded-md border border-input bg-background px-2 py-1 text-xs disabled:opacity-50">{Object.entries(CHANNEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></td>
                        <td className="p-3 min-w-[210px]"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${status[1]}`}>{status[0]}</span><div className="mt-2 h-1.5 rounded-full bg-secondary overflow-hidden"><div className="h-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, asset.progress || 0))}%` }} /></div><div className="text-[10px] text-foreground/45 mt-1">{asset.progress || 0}% · {asset.attempts || 0} tentativa(s)</div>{asset.last_error ? <div className="mt-1 text-[11px] text-red-600 max-w-[330px]" title={asset.last_error}>{asset.error_code ? `${asset.error_code}: ` : ""}{asset.last_error}</div> : null}</td>
                        <td className="p-3 text-xs text-foreground/55"><div>{formatDate(asset.last_event_at)}</div>{asset.next_retry_at ? <div>Próxima: {formatDate(asset.next_retry_at)}</div> : null}</td>
                        <td className="p-3"><div className="flex justify-end gap-1"><button disabled={!asset.v5_enrolled || actionLoading === `retry-${asset.id}`} onClick={() => runAction(`retry-${asset.id}`, { action: "retry_asset", asset_id: asset.id }, "Nova tentativa liberada")} className="p-2 rounded-md border border-border hover:text-primary disabled:opacity-30" title="Tentar novamente">{actionLoading === `retry-${asset.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}</button><button disabled={!asset.v5_enrolled || !asset.previous_version || actionLoading === `rollback-${asset.id}`} onClick={() => runAction(`rollback-${asset.id}`, { action: "rollback_asset", asset_id: asset.id }, "Rollback colocado na fila")} className="p-2 rounded-md border border-border hover:text-orange-600 disabled:opacity-30" title="Restaurar versão anterior"><RotateCcw className="w-4 h-4" /></button></div></td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!loading && tab === "releases" && (
            <div className="grid xl:grid-cols-[1fr_430px] gap-4">
              <div className="space-y-3">
                {data.releases.length === 0 ? <div className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-foreground/50">Nenhum release cadastrado.</div> : data.releases.map(release => (
                  <article key={release.id} className="rounded-lg border border-border bg-card p-4">
                    <div className="flex items-start justify-between gap-3"><div><div className="flex items-center gap-2"><strong>v{release.version}</strong><span className="text-xs rounded-full bg-secondary px-2 py-0.5">{CHANNEL[release.channel] || release.channel}</span><span className={`text-xs rounded-full px-2 py-0.5 ${release.status === "published" ? "bg-green-100 text-green-700" : release.status === "paused" ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{release.status}</span></div><p className="text-xs text-foreground/45 mt-1 break-all">{release.artifact_url}</p></div><div className="flex gap-1">{release.status === "published" ? <button onClick={() => runAction(`release-${release.id}`, { action: "update_release", release_id: release.id, status: "paused", rollout_percentage: release.rollout_percentage }, "Distribuição pausada")} className="p-2 border border-border rounded-md" title="Pausar"><Pause className="w-4 h-4" /></button> : <button onClick={() => runAction(`release-${release.id}`, { action: "update_release", release_id: release.id, status: "published", rollout_percentage: release.rollout_percentage }, "Release publicado")} className="p-2 border border-border rounded-md" title="Publicar"><Play className="w-4 h-4" /></button>}</div></div>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-4 text-xs"><div><span className="text-foreground/45">Distribuição</span><strong className="block">{release.rollout_percentage || 0}%</strong></div><div><span className="text-foreground/45">Sucesso</span><strong className="block text-green-600">{release.success_count || 0}</strong></div><div><span className="text-foreground/45">Falhas</span><strong className="block text-red-600">{release.failure_count || 0}</strong></div><div><span className="text-foreground/45">Rollback</span><strong className="block text-orange-600">{release.rollback_count || 0}</strong></div><div><span className="text-foreground/45">Publicado</span><strong className="block">{formatDate(release.published_at)}</strong></div></div>
                    <div className="mt-3 flex items-center gap-2"><span className="text-xs text-foreground/50">Ampliar para:</span>{[5, 10, 25, 50, 100].map(percent => <button key={percent} disabled={release.status !== "published"} onClick={() => runAction(`rollout-${release.id}`, { action: "update_release", release_id: release.id, status: release.status, rollout_percentage: percent }, `Distribuição ajustada para ${percent}%`)} className={`text-xs px-2 py-1 rounded border ${Number(release.rollout_percentage) === percent ? "border-primary text-primary" : "border-border"} disabled:opacity-30`}>{percent}%</button>)}</div>
                  </article>
                ))}
              </div>
              <form onSubmit={createRelease} className="rounded-lg border border-border bg-card p-4 space-y-3 h-fit">
                <div><h3 className="font-semibold">Cadastrar release</h3><p className="text-xs text-foreground/45">O pacote deve ser imutável e assinado.</p></div>
                <div className="grid grid-cols-2 gap-2"><label className="text-xs">Versão<input required value={releaseForm.version} onChange={event => setReleaseForm({ ...releaseForm, version: event.target.value })} placeholder="5.0.0" className="mt-1 w-full border border-input rounded-md px-3 py-2 bg-background" /></label><label className="text-xs">Canal<select value={releaseForm.channel} onChange={event => setReleaseForm({ ...releaseForm, channel: event.target.value })} className="mt-1 w-full border border-input rounded-md px-3 py-2 bg-background">{Object.entries(CHANNEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
                <label className="text-xs block">URL HTTPS do ZIP<input required value={releaseForm.artifact_url} onChange={event => setReleaseForm({ ...releaseForm, artifact_url: event.target.value })} className="mt-1 w-full border border-input rounded-md px-3 py-2 bg-background" /></label>
                <label className="text-xs block">SHA-256<input required value={releaseForm.sha256} onChange={event => setReleaseForm({ ...releaseForm, sha256: event.target.value })} className="mt-1 w-full border border-input rounded-md px-3 py-2 bg-background font-mono-tech" /></label>
                <label className="text-xs block">Thumbprint do certificado<input value={releaseForm.publisher_thumbprint} onChange={event => setReleaseForm({ ...releaseForm, publisher_thumbprint: event.target.value })} className="mt-1 w-full border border-input rounded-md px-3 py-2 bg-background font-mono-tech" /></label>
                <div className="grid grid-cols-3 gap-2"><label className="text-xs">Tamanho (bytes)<input type="number" min="0" value={releaseForm.file_size} onChange={event => setReleaseForm({ ...releaseForm, file_size: event.target.value })} className="mt-1 w-full border border-input rounded-md px-2 py-2 bg-background" /></label><label className="text-xs">Distribuição %<input type="number" min="0" max="100" value={releaseForm.rollout_percentage} onChange={event => setReleaseForm({ ...releaseForm, rollout_percentage: event.target.value })} className="mt-1 w-full border border-input rounded-md px-2 py-2 bg-background" /></label><label className="text-xs">Pausa em falha %<input type="number" min="0.1" max="100" step="0.1" value={releaseForm.failure_threshold_percentage} onChange={event => setReleaseForm({ ...releaseForm, failure_threshold_percentage: event.target.value })} className="mt-1 w-full border border-input rounded-md px-2 py-2 bg-background" /></label></div>
                <label className="text-xs block">Notas<textarea rows={3} value={releaseForm.release_notes} onChange={event => setReleaseForm({ ...releaseForm, release_notes: event.target.value })} className="mt-1 w-full border border-input rounded-md px-3 py-2 bg-background resize-none" /></label>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={releaseForm.publish} onChange={event => setReleaseForm({ ...releaseForm, publish: event.target.checked })} />Publicar imediatamente</label>
                <button disabled={actionLoading === "release"} className="w-full rounded-md bg-primary text-white py-2 text-sm font-semibold disabled:opacity-50">{actionLoading === "release" ? "Salvando..." : "Salvar release"}</button>
              </form>
            </div>
          )}

          {!loading && tab === "enrollment" && (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="rounded-lg border border-border bg-card p-5"><h3 className="font-semibold">Gerar token de instalação</h3><p className="text-sm text-foreground/50 mt-1">Use um token por máquina. Ele expira e é trocado por uma credencial exclusiva do dispositivo.</p><div className="grid md:grid-cols-4 gap-3 mt-4"><label className="text-xs md:col-span-2">Empresa<select value={enrollment.client_id} onChange={event => setEnrollment({ ...enrollment, client_id: event.target.value })} className="mt-1 w-full border border-input rounded-md px-3 py-2 bg-background"><option value="">Selecione...</option>{clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label><label className="text-xs">Canal<select value={enrollment.channel} onChange={event => setEnrollment({ ...enrollment, channel: event.target.value })} className="mt-1 w-full border border-input rounded-md px-3 py-2 bg-background">{Object.entries(CHANNEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="text-xs">Validade (horas)<input type="number" min="1" max="168" value={enrollment.expires_hours} onChange={event => setEnrollment({ ...enrollment, expires_hours: Number(event.target.value) })} className="mt-1 w-full border border-input rounded-md px-3 py-2 bg-background" /></label></div><button onClick={generateEnrollment} disabled={actionLoading === "token"} className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary text-white px-4 py-2 text-sm font-semibold disabled:opacity-50"><KeyRound className="w-4 h-4" />{actionLoading === "token" ? "Gerando..." : "Gerar token"}</button></div>
              {generatedToken && <div className="rounded-lg border border-amber-300 bg-amber-50 p-5"><div className="flex items-center justify-between"><div><h3 className="font-semibold text-amber-900">Copie agora</h3><p className="text-xs text-amber-800">O token não poderá ser consultado novamente.</p></div><button onClick={copyToken} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white border border-amber-300 text-sm"><Clipboard className="w-4 h-4" />Copiar</button></div><code className="block mt-3 p-3 rounded bg-slate-900 text-green-300 break-all text-xs">{generatedToken}</code><code className="block mt-3 p-3 rounded bg-white border border-amber-200 text-xs break-all">SentixAgentSetup.exe --enrollment-token {generatedToken} --channel {enrollment.channel}</code></div>}
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 flex gap-3"><ShieldCheck className="w-5 h-5 shrink-0" /><p>Somente distribua o instalador após assinar <strong>SentixAgentSetup.exe</strong> e <strong>SentixUpdater.exe</strong> com o certificado de Code Signing da TEC.IN MSP.</p></div>
            </div>
          )}

          {!loading && tab === "history" && (
            <div className="rounded-lg border border-border overflow-x-auto"><table className="w-full text-sm min-w-[900px]"><thead className="bg-secondary/40 text-xs uppercase text-foreground/55"><tr><th className="text-left p-3">Data</th><th className="text-left p-3">Ativo</th><th className="text-left p-3">Versão</th><th className="text-left p-3">Etapa</th><th className="text-left p-3">Detalhes</th></tr></thead><tbody>{data.events.map(event => { const status = STATUS[event.status] || [event.status, "bg-slate-100"]; return <tr key={event.id} className="border-t border-border"><td className="p-3 text-xs">{formatDate(event.occurred_at)}</td><td className="p-3"><strong>{event.hostname}</strong><div className="text-xs text-foreground/45">{clientMap[event.client_id] || ""}</div></td><td className="p-3 text-xs">{event.from_version || "—"} → {event.target_version || "—"}</td><td className="p-3"><span className={`text-xs px-2 py-0.5 rounded-full ${status[1]}`}>{status[0]}</span></td><td className="p-3 text-xs text-foreground/60">{event.error_code ? <span className="text-red-600">{event.error_code}: {event.error_message}</span> : `${event.progress || 0}%`}</td></tr>; })}</tbody></table></div>
          )}
        </main>
      </div>
    </div>
  );
}
