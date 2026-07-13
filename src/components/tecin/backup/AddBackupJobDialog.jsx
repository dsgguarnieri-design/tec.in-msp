import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { FolderOpen } from "lucide-react";
import FolderExplorer from "./FolderExplorer";

export default function AddBackupJobDialog({ open, onOpenChange, clients, connections, assets, onCreated, editItem }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showExplorer, setShowExplorer] = useState(false);

  const handleExplorerApply = (paths) => {
    const existing = form.source_paths.split("\n").map(s => s.trim()).filter(Boolean);
    const merged = [...new Set([...existing, ...paths])];
    setForm({ ...form, source_paths: merged.join("\n") });
  };
  const [form, setForm] = useState(editItem ? {
    client_id: editItem.client_id || "",
    asset_id: editItem.asset_id || "",
    storage_connection_id: editItem.storage_connection_id || "",
    job_name: editItem.job_name || "",
    source_paths: (editItem.source_paths || []).join("\n"),
    schedule: editItem.schedule || "daily",
    backup_type: editItem.backup_type || "incremental",
    encryption_enabled: editItem.encryption_enabled ?? true,
    encryption_password: editItem.encryption_password || "",
    retention_days: editItem.retention_days || 30,
    retention_policy: editItem.retention_policy || "simple",
    retention_daily_days: editItem.retention_daily_days || 7,
    retention_weekly_weeks: editItem.retention_weekly_weeks || 4,
    retention_monthly_months: editItem.retention_monthly_months || 12,
    database_backup_enabled: editItem.database_backup_enabled || false,
    database_type: editItem.database_type || "",
    database_connection_string: editItem.database_connection_string || "",
  } : {
    client_id: "",
    asset_id: "",
    storage_connection_id: "",
    job_name: "",
    source_paths: "",
    schedule: "daily",
    backup_type: "incremental",
    encryption_enabled: true,
    encryption_password: "",
    retention_days: 30,
    retention_policy: "simple",
    retention_daily_days: 7,
    retention_weekly_weeks: 4,
    retention_monthly_months: 12,
    database_backup_enabled: false,
    database_type: "",
    database_connection_string: "",
  });

  const filteredConnections = connections.filter(c => c.client_id === form.client_id);
  const filteredAssets = assets.filter(a => a.client_id === form.client_id);

  const handleSubmit = async () => {
    if (!form.client_id || !form.storage_connection_id || !form.job_name) return;
    setLoading(true);
    setError("");
    try {
      const asset = form.asset_id ? assets.find(a => a.id === form.asset_id) : null;
      const jobData = {
        client_id: form.client_id,
        asset_id: form.asset_id || null,
        hostname: asset?.hostname || null,
        storage_connection_id: form.storage_connection_id,
        job_name: form.job_name,
        source_paths: form.source_paths.split("\n").map(s => s.trim()).filter(Boolean),
        schedule: form.schedule,
        backup_type: form.backup_type,
        encryption_enabled: form.encryption_enabled,
        encryption_password: form.encryption_password || undefined,
        retention_days: form.retention_days,
        retention_policy: form.retention_policy,
        retention_daily_days: form.retention_policy === "tiered" ? form.retention_daily_days : undefined,
        retention_weekly_weeks: form.retention_policy === "tiered" ? form.retention_weekly_weeks : undefined,
        retention_monthly_months: form.retention_policy === "tiered" ? form.retention_monthly_months : undefined,
        database_backup_enabled: form.database_backup_enabled,
        database_type: form.database_backup_enabled ? form.database_type : undefined,
        database_connection_string: form.database_backup_enabled ? form.database_connection_string : undefined,
      };
      if (editItem) {
        await base44.entities.BackupJob.update(editItem.id, jobData);
      } else {
        await base44.entities.BackupJob.create({ ...jobData, status: "active", last_run_status: "never", total_backup_size_mb: 0, last_run_size_mb: 0 });
      }
      onCreated();
      onOpenChange(false);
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
          <DialogTitle>{editItem ? "Editar Job" : "Novo Job de Backup"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Cliente</Label>
            <Select value={form.client_id} onValueChange={v => setForm({ ...form, client_id: v, asset_id: "", storage_connection_id: "" })}>
              <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
              <SelectContent>
                {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Storage</Label>
            <Select value={form.storage_connection_id} onValueChange={v => setForm({ ...form, storage_connection_id: v })} disabled={!form.client_id}>
              <SelectTrigger><SelectValue placeholder="Selecione o storage" /></SelectTrigger>
              <SelectContent>
                {filteredConnections.map(c => <SelectItem key={c.id} value={c.id}>{c.display_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Ativo (opcional)</Label>
            <Select value={form.asset_id} onValueChange={v => setForm({ ...form, asset_id: v })} disabled={!form.client_id}>
              <SelectTrigger><SelectValue placeholder="Sem ativo vinculado" /></SelectTrigger>
              <SelectContent>
                {filteredAssets.map(a => <SelectItem key={a.id} value={a.id}>{a.hostname}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Nome do Job</Label>
            <Input value={form.job_name} onChange={e => setForm({ ...form, job_name: e.target.value })} placeholder="Ex: Documentos - Servidor Principal" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <Label>Pastas para Backup</Label>
              <Button type="button" variant="outline" size="sm" onClick={() => setShowExplorer(true)} disabled={!form.asset_id}>
                <FolderOpen className="w-3.5 h-3.5 mr-1" /> Explorar
              </Button>
            </div>
            <textarea
              className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={form.source_paths}
              onChange={e => setForm({ ...form, source_paths: e.target.value })}
              placeholder={"Clique em Explorar ou digite manualmente (uma por linha)"}
            />
            {!form.asset_id && (
              <p className="text-xs text-foreground/40 mt-1">Selecione um ativo para explorar as pastas da máquina</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Agendamento</Label>
              <Select value={form.schedule} onValueChange={v => setForm({ ...form, schedule: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="hourly">A cada hora</SelectItem>
                  <SelectItem value="every_6h">A cada 6 horas</SelectItem>
                  <SelectItem value="daily">Diário</SelectItem>
                  <SelectItem value="weekly">Semanal</SelectItem>
                  <SelectItem value="monthly">Mensal</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Tipo</Label>
              <Select value={form.backup_type} onValueChange={v => setForm({ ...form, backup_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="incremental">Incremental</SelectItem>
                  <SelectItem value="full">Completo</SelectItem>
                  <SelectItem value="baremetal">Bare-Metal (Imagem de Disco)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Política de Retenção</Label>
            <Select value={form.retention_policy} onValueChange={v => setForm({ ...form, retention_policy: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="simple">Simples (N dias)</SelectItem>
                <SelectItem value="tiered">Em Camadas (GFS: Diário/Semanal/Mensal)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.retention_policy === "simple" ? (
            <div>
              <Label>Retenção (dias)</Label>
              <Input type="number" value={form.retention_days} onChange={e => setForm({ ...form, retention_days: Number(e.target.value) })} />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Diário (dias)</Label>
                <Input type="number" value={form.retention_daily_days} onChange={e => setForm({ ...form, retention_daily_days: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Semanal (semanas)</Label>
                <Input type="number" value={form.retention_weekly_weeks} onChange={e => setForm({ ...form, retention_weekly_weeks: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Mensal (meses)</Label>
                <Input type="number" value={form.retention_monthly_months} onChange={e => setForm({ ...form, retention_monthly_months: Number(e.target.value) })} />
              </div>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Switch checked={form.encryption_enabled} onCheckedChange={v => setForm({ ...form, encryption_enabled: v })} />
            <Label>Criptografar backups</Label>
          </div>
          {form.encryption_enabled && (
            <div>
              <Label>Senha de Criptografia</Label>
              <Input type="password" value={form.encryption_password} onChange={e => setForm({ ...form, encryption_password: e.target.value })} placeholder="Deixe vazio para gerar automático" />
            </div>
          )}
          <div className="border-t border-border pt-3">
            <div className="flex items-center gap-2 mb-2">
              <Switch checked={form.database_backup_enabled} onCheckedChange={v => setForm({ ...form, database_backup_enabled: v })} />
              <Label>Incluir backup de banco de dados</Label>
            </div>
            {form.database_backup_enabled && (
              <div className="space-y-3 pl-1">
                <div>
                  <Label>Tipo de Banco</Label>
                  <Select value={form.database_type} onValueChange={v => setForm({ ...form, database_type: v })}>
                    <SelectTrigger><SelectValue placeholder="Selecione o banco" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sqlserver">SQL Server</SelectItem>
                      <SelectItem value="mysql">MySQL</SelectItem>
                      <SelectItem value="postgresql">PostgreSQL</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>String de Conexão</Label>
                  <Input
                    value={form.database_connection_string}
                    onChange={e => setForm({ ...form, database_connection_string: e.target.value })}
                    placeholder={form.database_type === "sqlserver" ? "Server=host;Database=db;User Id=user;Password=pass" : form.database_type === "mysql" ? "--host=host --user=user --password=pass dbname" : "postgresql://user:pass@host:5432/dbname"}
                  />
                  <p className="text-xs text-foreground/40 mt-1">
                    {form.database_type === "sqlserver" ? "Requer sqlcmd instalado na máquina." : form.database_type === "mysql" ? "Requer mysqldump instalado na máquina." : "Requer pg_dump instalado na máquina."}
                  </p>
                </div>
              </div>
            )}
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <FolderExplorer
          open={showExplorer}
          onOpenChange={setShowExplorer}
          assetId={form.asset_id}
          hostname={assets.find(a => a.id === form.asset_id)?.hostname}
          selectedPaths={form.source_paths.split("\n").map(s => s.trim()).filter(Boolean)}
          onApply={handleExplorerApply}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={loading || !form.client_id || !form.storage_connection_id || !form.job_name}>
            {loading ? "Salvando..." : editItem ? "Salvar Alterações" : "Criar Job"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}