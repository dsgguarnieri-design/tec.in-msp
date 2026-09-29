import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { FolderOpen, HardDrive, Plus, Server, Trash2, Wifi, WifiOff } from "lucide-react";
import FolderExplorer from "./FolderExplorer";

const FREQUENCIES = [
  { value: "daily", label: "Diário" },
  { value: "weekly", label: "Semanal" },
  { value: "monthly", label: "Mensal" },
];
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTH_DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
const TIME_SUGGESTIONS = [...new Set([
  "08:00", "12:00", "18:00", "22:00", "02:00",
  ...Array.from({ length: 48 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, "0")}:${index % 2 ? "30" : "00"}`),
])];

const normalizeTimes = (value, legacySchedule) => {
  const fallback = legacySchedule === "hourly" || legacySchedule === "every_6h" ? ["02:00"] : ["02:00"];
  const source = Array.isArray(value) && value.length ? value : fallback;
  return [...new Set(source.filter(time => /^\d{2}:\d{2}$/.test(time)))].sort();
};

const normalizeNumbers = (value, min, max, fallback) => {
  const source = Array.isArray(value) && value.length ? value : fallback;
  return [...new Set(source.map(Number).filter(number => Number.isInteger(number) && number >= min && number <= max))].sort((a, b) => a - b);
};

const initialForm = item => item ? {
  client_id: item.client_id || "",
  asset_id: item.asset_id || "",
  storage_connection_id: item.storage_connection_id || "",
  job_name: item.job_name || "",
  source_paths: (item.source_paths || []).join("\n"),
  source_username: item.source_username || "",
  source_password: "",
  schedule: ["daily", "weekly", "monthly"].includes(item.schedule) ? item.schedule : "daily",
  run_at_times: normalizeTimes(item.run_at_times, item.schedule),
  days_of_week: normalizeNumbers(item.days_of_week, 0, 6, [1]),
  days_of_month: normalizeNumbers(item.days_of_month, 1, 31, [1]),
  encryption_enabled: item.encryption_enabled !== false,
  encryption_password: "",
  retention_days: item.retention_days ?? 30,
  database_backup_enabled: item.database_backup_enabled === true,
  database_type: item.database_type || "",
  database_connection_string: "",
} : {
  client_id: "", asset_id: "", storage_connection_id: "", job_name: "", source_paths: "",
  source_username: "", source_password: "", schedule: "daily", run_at_times: ["02:00"],
  days_of_week: [1], days_of_month: [1], encryption_enabled: true, encryption_password: "",
  retention_days: 30, database_backup_enabled: false, database_type: "", database_connection_string: "",
};

function isAgentOnline(asset) {
  const lastSeen = asset?.last_seen_at ? new Date(asset.last_seen_at).getTime() : 0;
  return asset?.registered_by_agent === true && lastSeen > Date.now() - 10 * 60 * 1000;
}

export default function AddBackupJobDialog({ open, onOpenChange, clients, connections, assets, onCreated, editItem }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showExplorer, setShowExplorer] = useState(false);
  const [form, setForm] = useState(() => initialForm(editItem));

  const filteredConnections = useMemo(
    () => connections.filter(connection => connection.client_id === form.client_id && connection.storage_type === "s3_compatible"),
    [connections, form.client_id]
  );
  const filteredAssets = useMemo(
    () => assets.filter(asset => asset.client_id === form.client_id && asset.registered_by_agent === true),
    [assets, form.client_id]
  );
  const selectedAsset = assets.find(asset => asset.id === form.asset_id);
  const hasUncPath = form.source_paths.split("\n").some(path => path.trim().startsWith("\\\\"));

  const handleExplorerApply = paths => {
    const existing = form.source_paths.split("\n").map(value => value.trim()).filter(Boolean);
    setForm(current => ({ ...current, source_paths: [...new Set([...existing, ...paths])].join("\n") }));
  };

  const toggleNumber = (field, value) => {
    setForm(current => {
      const selected = current[field].includes(value);
      const next = selected ? current[field].filter(item => item !== value) : [...current[field], value];
      return { ...current, [field]: next.sort((a, b) => a - b) };
    });
  };

  const addTime = () => setForm(current => {
    const suggestion = TIME_SUGGESTIONS.find(time => !current.run_at_times.includes(time));
    return suggestion ? { ...current, run_at_times: [...current.run_at_times, suggestion] } : current;
  });

  const handleSubmit = async () => {
    if (!form.client_id || !form.asset_id || !form.storage_connection_id || !form.job_name.trim()) {
      setError("Cliente, máquina com agente, storage e nome são obrigatórios.");
      return;
    }
    if (!editItem && form.encryption_enabled && !form.encryption_password) {
      setError("Defina e guarde a senha de criptografia; ela será necessária para restaurar os arquivos.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await base44.functions.invoke("saveBackupJob", {
        id: editItem?.id,
        data: {
          ...form,
          source_paths: form.source_paths.split("\n").map(path => path.trim()).filter(Boolean),
          retention_days: Number(form.retention_days),
        },
      });
      if (!response.data?.success) throw new Error(response.data?.error || "Falha ao salvar o job");
      onCreated();
      onOpenChange(false);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editItem ? "Editar Job Local" : "Novo Job de Backup Local"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
            <div className="flex items-start gap-2">
              <Server className="w-4 h-4 mt-0.5 shrink-0" />
              <span>O Sentix Agent da máquina selecionada lê as pastas locais ou compartilhadas e envia a cópia criptografada ao Wasabi. O navegador nunca acessa diretamente os arquivos do servidor.</span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Cliente *</Label>
              <Select value={form.client_id} disabled={!!editItem} onValueChange={value => setForm(current => ({ ...current, client_id: value, asset_id: "", storage_connection_id: "" }))}>
                <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
                <SelectContent>{clients.map(client => <SelectItem key={client.id} value={client.id}>{client.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Máquina com Sentix Agent *</Label>
              <Select value={form.asset_id} disabled={!form.client_id || !!editItem} onValueChange={value => setForm(current => ({ ...current, asset_id: value }))}>
                <SelectTrigger><SelectValue placeholder="Selecione a máquina" /></SelectTrigger>
                <SelectContent>
                  {filteredAssets.map(asset => (
                    <SelectItem key={asset.id} value={asset.id}>{asset.hostname} — {isAgentOnline(asset) ? "online" : "offline"}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.client_id && filteredAssets.length === 0 && <p className="text-xs text-red-500 mt-1">Nenhum Sentix Agent instalado para este cliente.</p>}
            </div>
          </div>

          {selectedAsset && (
            <div className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${isAgentOnline(selectedAsset) ? "border-green-200 bg-green-50 text-green-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
              {isAgentOnline(selectedAsset) ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
              {isAgentOnline(selectedAsset)
                ? `Agente online — ${selectedAsset.hostname}`
                : `Agente offline — o job pode ser salvo, mas só executará quando ${selectedAsset.hostname} voltar a comunicar.`}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Storage S3/Wasabi *</Label>
              <Select value={form.storage_connection_id} disabled={!form.client_id || !!editItem} onValueChange={value => setForm(current => ({ ...current, storage_connection_id: value }))}>
                <SelectTrigger><SelectValue placeholder="Selecione o storage" /></SelectTrigger>
                <SelectContent>{filteredConnections.map(connection => <SelectItem key={connection.id} value={connection.id}>{connection.display_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Nome do Job *</Label>
              <Input value={form.job_name} onChange={event => setForm(current => ({ ...current, job_name: event.target.value }))} placeholder="Ex: Arquivos do servidor principal" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <Label>Pastas locais ou compartilhamentos *</Label>
              <Button type="button" variant="outline" size="sm" onClick={() => setShowExplorer(true)} disabled={!form.asset_id || !isAgentOnline(selectedAsset)}>
                <FolderOpen className="w-3.5 h-3.5 mr-1" /> Explorar na máquina
              </Button>
            </div>
            <textarea
              className="w-full min-h-[90px] rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={form.source_paths}
              onChange={event => setForm(current => ({ ...current, source_paths: event.target.value }))}
              placeholder={"C:\\Dados\n\\\\servidor\\compartilhamento"}
            />
            <p className="text-xs text-foreground/40 mt-1">Uma origem por linha. A exploração depende do agente estar online.</p>
          </div>

          {hasUncPath && (
            <div className="rounded-lg border p-3 space-y-3">
              <div>
                <Label className="text-sm">Credencial do compartilhamento (opcional)</Label>
                <p className="text-xs text-foreground/40">Deixe em branco se a conta da máquina já tiver permissão no caminho UNC.</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <Input value={form.source_username} onChange={event => setForm(current => ({ ...current, source_username: event.target.value }))} placeholder="DOMINIO\\usuario" autoComplete="off" />
                <Input type="password" value={form.source_password} onChange={event => setForm(current => ({ ...current, source_password: event.target.value }))} placeholder={editItem ? "Senha preservada se ficar vazio" : "Senha"} autoComplete="new-password" data-lpignore="true" />
              </div>
            </div>
          )}

          <div>
            <Label>Frequência *</Label>
            <Select value={form.schedule} onValueChange={value => setForm(current => ({ ...current, schedule: value }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{FREQUENCIES.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          {form.schedule === "weekly" && (
            <div>
              <Label>Dias da semana *</Label>
              <div className="grid grid-cols-7 gap-1.5 mt-1.5">
                {WEEKDAYS.map((day, index) => {
                  const selected = form.days_of_week.includes(index);
                  return <button key={day} type="button" aria-pressed={selected} onClick={() => toggleNumber("days_of_week", index)} className={`h-9 rounded-md border text-xs font-medium ${selected ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background hover:bg-secondary"}`}>{day}</button>;
                })}
              </div>
            </div>
          )}

          {form.schedule === "monthly" && (
            <div>
              <Label>Dias do mês *</Label>
              <div className="grid grid-cols-7 gap-1.5 mt-1.5">
                {MONTH_DAYS.map(day => {
                  const selected = form.days_of_month.includes(day);
                  return <button key={day} type="button" aria-pressed={selected} onClick={() => toggleNumber("days_of_month", day)} className={`h-8 rounded-md border text-xs font-medium ${selected ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background hover:bg-secondary"}`}>{day}</button>;
                })}
              </div>
              <p className="text-xs text-foreground/40 mt-1">Dias inexistentes em meses mais curtos são ignorados.</p>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-3">
              <Label>Horários (Brasília) *</Label>
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={addTime} disabled={form.run_at_times.length >= TIME_SUGGESTIONS.length}>
                <Plus className="w-3 h-3 mr-1" /> Adicionar horário
              </Button>
            </div>
            <div className="space-y-2 mt-1.5">
              {form.run_at_times.map((time, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Input type="time" value={time} onChange={event => setForm(current => ({ ...current, run_at_times: current.run_at_times.map((item, itemIndex) => itemIndex === index ? event.target.value : item) }))} />
                  <Button type="button" size="sm" variant="ghost" className="h-9 w-9 p-0 text-red-500" disabled={form.run_at_times.length === 1} onClick={() => setForm(current => ({ ...current, run_at_times: current.run_at_times.filter((_, itemIndex) => itemIndex !== index) }))}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Retenção (dias) *</Label>
              <Input type="number" min="0" max="3650" value={form.retention_days} onChange={event => setForm(current => ({ ...current, retention_days: Number(event.target.value) }))} />
              <p className="text-xs text-foreground/40 mt-1">Use 0 para preservar todas as versões.</p>
            </div>
            <div className="rounded-lg border px-3 py-2 text-xs text-foreground/60 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-primary shrink-0" />
              Cada execução cria um ponto de restauração completo e independente.
            </div>
          </div>

          <div className="rounded-lg border p-3 space-y-3">
            <div className="flex items-center justify-between">
              <div><Label>Criptografia AES-256</Label><p className="text-xs text-foreground/40">A senha não volta para a tela e é obrigatória para restaurar.</p></div>
              <Switch checked={form.encryption_enabled} onCheckedChange={value => setForm(current => ({ ...current, encryption_enabled: value }))} />
            </div>
            {form.encryption_enabled && <Input type="password" value={form.encryption_password} onChange={event => setForm(current => ({ ...current, encryption_password: event.target.value }))} placeholder={editItem ? "Senha preservada se ficar vazio" : "Defina a senha de criptografia"} autoComplete="new-password" data-lpignore="true" />}
          </div>

          <div className="rounded-lg border p-3">
            <div className="flex items-center gap-2 mb-2">
              <Switch checked={form.database_backup_enabled} onCheckedChange={value => setForm(current => ({ ...current, database_backup_enabled: value }))} />
              <Label>Incluir dump de banco de dados</Label>
            </div>
            {form.database_backup_enabled && (
              <div className="grid sm:grid-cols-2 gap-3">
                <Select value={form.database_type} onValueChange={value => setForm(current => ({ ...current, database_type: value }))}>
                  <SelectTrigger><SelectValue placeholder="Tipo do banco" /></SelectTrigger>
                  <SelectContent><SelectItem value="sqlserver">SQL Server</SelectItem><SelectItem value="mysql">MySQL</SelectItem><SelectItem value="postgresql">PostgreSQL</SelectItem></SelectContent>
                </Select>
                <Input type="password" value={form.database_connection_string} onChange={event => setForm(current => ({ ...current, database_connection_string: event.target.value }))} placeholder={editItem ? "Conexão preservada se ficar vazio" : "String de conexão"} autoComplete="new-password" data-lpignore="true" />
              </div>
            )}
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <FolderExplorer open={showExplorer} onOpenChange={setShowExplorer} assetId={form.asset_id} hostname={selectedAsset?.hostname} selectedPaths={form.source_paths.split("\n").map(path => path.trim()).filter(Boolean)} onApply={handleExplorerApply} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={loading}>{loading ? "Salvando..." : editItem ? "Salvar Alterações" : "Criar Job"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

