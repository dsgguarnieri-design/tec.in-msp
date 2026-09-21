import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

const FREQ = [
  { value: "daily", label: "Diário" },
  { value: "weekly", label: "Semanal" },
  { value: "every_6h", label: "A cada 6 horas" },
  { value: "hourly", label: "A cada hora" },
];
const WEEKDAYS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

const MODES = [
  { value: "full", label: "Completo" },
  { value: "incremental", label: "Incremental" },
  { value: "differential", label: "Diferencial" },
];
const modeLabel = (m) => MODES.find(x => x.value === m)?.label || "Completo";

const LAST_RUN_LABEL = { success: "concluído", partial: "com pendências", failed: "falhou", never: "nunca executado" };
const LAST_RUN_STYLES = { success: "text-green-600", partial: "text-orange-500", failed: "text-red-500", never: "text-foreground/40" };

function scheduleLabel(t) {
  if (t.frequency === "daily") return `Diário às ${t.run_at_time || "02:00"}`;
  if (t.frequency === "weekly") return `${WEEKDAYS[t.day_of_week ?? 1]} às ${t.run_at_time || "02:00"}`;
  return FREQ.find(f => f.value === t.frequency)?.label || t.frequency;
}

export default function SaasTaskManager({ source, tasks, onChanged }) {
  const { toast } = useToast();
  const [showDialog, setShowDialog] = useState(false);
  const [editTask, setEditTask] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(null);

  const openNew = () => {
    setEditTask(null);
    setForm({ name: "", frequency: "daily", backup_mode: "full", run_at_time: "02:00", day_of_week: 1, enabled: true });
    setShowDialog(true);
  };

  const openEdit = (t) => {
    setEditTask(t);
    setForm({
      name: t.name || "",
      frequency: t.frequency || "daily",
      backup_mode: t.backup_mode || "full",
      run_at_time: t.run_at_time || "02:00",
      day_of_week: t.day_of_week ?? 1,
      enabled: t.enabled !== false,
    });
    setShowDialog(true);
  };

  const save = async () => {
    if (["daily", "weekly"].includes(form.frequency) && !form.run_at_time) {
      toast({ title: "Defina o horário da rotina", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const data = {
        source_id: source.id,
        client_id: source.client_id,
        name: form.name?.trim() || scheduleLabel(form),
        frequency: form.frequency,
        backup_mode: form.backup_mode,
        run_at_time: ["daily", "weekly"].includes(form.frequency) ? form.run_at_time : "",
        day_of_week: form.frequency === "weekly" ? form.day_of_week : null,
        enabled: form.enabled,
        next_run_at: null,
      };
      if (editTask) {
        await base44.entities.SaaSBackupTask.update(editTask.id, data);
        toast({ title: "Rotina atualizada", description: "A próxima execução será reagendada automaticamente." });
      } else {
        await base44.entities.SaaSBackupTask.create(data);
        toast({ title: "Rotina criada", description: "A primeira execução acontece no horário agendado." });
      }
      setShowDialog(false);
      onChanged();
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (t, enabled) => {
    try {
      await base44.entities.SaaSBackupTask.update(t.id, { enabled, next_run_at: null });
      onChanged();
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    }
  };

  const remove = async (t) => {
    if (!confirm(`Excluir a rotina "${t.name}"?`)) return;
    try {
      await base44.entities.SaaSBackupTask.delete(t.id);
      toast({ title: "Rotina excluída" });
      onChanged();
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="rounded-lg border p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <CalendarClock className="w-3.5 h-3.5 text-primary" /> Rotinas automáticas
        </div>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={openNew}>
          <Plus className="w-3 h-3 mr-1" /> Nova rotina
        </Button>
      </div>

      {tasks.length === 0 ? (
        <p className="text-xs text-foreground/40">Nenhuma rotina configurada — os backups desta fonte são apenas manuais.</p>
      ) : (
        <div className="space-y-1.5">
          {tasks.map(t => (
            <div key={t.id} className="flex items-center gap-2 rounded-md border px-2.5 py-2">
              <Switch checked={t.enabled !== false} onCheckedChange={v => toggle(t, v)} className="scale-90" aria-label="Ativar rotina" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground truncate">{t.name}</p>
                <p className="text-[11px] text-foreground/50 truncate">
                  {scheduleLabel(t)} • {modeLabel(t.backup_mode)} • próxima: {t.next_run_at ? new Date(t.next_run_at).toLocaleString("pt-BR") : "agendando…"}
                </p>
              </div>
              <span className={`text-[11px] shrink-0 ${LAST_RUN_STYLES[t.last_run_status] || ""}`}>
                {LAST_RUN_LABEL[t.last_run_status] || ""}
              </span>
              <Button size="sm" variant="ghost" className="h-6 w-6 p-0 shrink-0" onClick={() => openEdit(t)} aria-label="Editar rotina">
                <Pencil className="w-3 h-3" />
              </Button>
              <Button size="sm" variant="ghost" className="h-6 w-6 p-0 shrink-0 text-red-500" onClick={() => remove(t)} aria-label="Excluir rotina">
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {showDialog && form && (
        <Dialog open onOpenChange={() => setShowDialog(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editTask ? "Editar Rotina" : "Nova Rotina de Backup"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label className="text-xs">Nome (opcional)</Label>
                <Input
                  placeholder="ex: Backup diário noturno"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div>
                <Label className="text-xs">Frequência *</Label>
                <Select value={form.frequency} onValueChange={v => setForm(f => ({ ...f, frequency: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FREQ.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Modo de backup *</Label>
                <Select value={form.backup_mode} onValueChange={v => setForm(f => ({ ...f, backup_mode: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MODES.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-xs text-foreground/40 mt-1">
                  Incremental/Diferencial copiam apenas o que mudou (OneDrive e SharePoint)
                </p>
              </div>
              {["daily", "weekly"].includes(form.frequency) && (
                <div>
                  <Label className="text-xs">Horário (Brasília) *</Label>
                  <Input
                    type="time"
                    value={form.run_at_time}
                    onChange={e => setForm(f => ({ ...f, run_at_time: e.target.value }))}
                  />
                </div>
              )}
              {form.frequency === "weekly" && (
                <div>
                  <Label className="text-xs">Dia da semana *</Label>
                  <Select value={String(form.day_of_week)} onValueChange={v => setForm(f => ({ ...f, day_of_week: Number(v) }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {WEEKDAYS.map((d, i) => <SelectItem key={i} value={String(i)}>{d}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label className="text-xs">Rotina ativa</Label>
                  <p className="text-xs text-foreground/40">Rotinas pausadas não são executadas</p>
                </div>
                <Switch checked={form.enabled} onCheckedChange={v => setForm(f => ({ ...f, enabled: v }))} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setShowDialog(false)}>Cancelar</Button>
              <Button disabled={saving} onClick={save}>{saving ? "Salvando…" : editTask ? "Salvar" : "Criar rotina"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}