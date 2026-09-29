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
  { value: "monthly", label: "Mensal" },
];
const WEEKDAYS = [
  { short: "Dom", long: "Domingo" },
  { short: "Seg", long: "Segunda-feira" },
  { short: "Ter", long: "Terça-feira" },
  { short: "Qua", long: "Quarta-feira" },
  { short: "Qui", long: "Quinta-feira" },
  { short: "Sex", long: "Sexta-feira" },
  { short: "Sáb", long: "Sábado" },
];
const MONTH_DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
const SUGGESTED_TIMES = [...new Set([
  "08:00", "12:00", "18:00", "22:00", "02:00",
  ...Array.from({ length: 48 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, "0")}:${index % 2 ? "30" : "00"}`),
])];

const LAST_RUN_LABEL = { success: "concluído", partial: "com pendências", failed: "falhou", never: "nunca executado" };
const LAST_RUN_STYLES = { success: "text-green-600", partial: "text-orange-500", failed: "text-red-500", never: "text-foreground/40" };

function uniqueSortedTimes(times, fallback = true) {
  const values = [...new Set((Array.isArray(times) ? times : []).filter(time => /^\d{2}:\d{2}$/.test(time)))].sort();
  return values.length || !fallback ? values : ["02:00"];
}

function numberList(value, legacyValue, min, max, fallback) {
  const values = Array.isArray(value) && value.length ? value : legacyValue !== undefined && legacyValue !== null ? [legacyValue] : fallback;
  return [...new Set(values.map(Number).filter(number => Number.isInteger(number) && number >= min && number <= max))].sort((a, b) => a - b);
}

function humanList(values) {
  if (values.length <= 1) return values[0] || "";
  return `${values.slice(0, -1).join(", ")} e ${values.at(-1)}`;
}

function taskTimes(task) {
  return uniqueSortedTimes(task.run_at_times?.length ? task.run_at_times : [task.run_at_time || "02:00"]);
}

function scheduleLabel(task) {
  const times = humanList(taskTimes(task));
  if (task.frequency === "daily") return `Diário às ${times}`;
  if (task.frequency === "weekly") {
    const days = numberList(task.days_of_week, task.day_of_week, 0, 6, [1]).map(day => WEEKDAYS[day].short);
    return `${humanList(days)} às ${times}`;
  }
  if (task.frequency === "monthly") {
    const days = numberList(task.days_of_month, undefined, 1, 31, [1]);
    return `Dias ${humanList(days.map(String))} às ${times}`;
  }
  return FREQ.find(frequency => frequency.value === task.frequency)?.label || task.frequency;
}

export default function SaasTaskManager({ source, tasks, onChanged }) {
  const { toast } = useToast();
  const [showDialog, setShowDialog] = useState(false);
  const [editTask, setEditTask] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(null);

  const openNew = () => {
    setEditTask(null);
    setForm({ name: "", frequency: "daily", run_at_times: ["02:00"], days_of_week: [1], days_of_month: [1], enabled: true });
    setShowDialog(true);
  };

  const openEdit = task => {
    setEditTask(task);
    setForm({
      name: task.name || "",
      frequency: ["daily", "weekly", "monthly"].includes(task.frequency) ? task.frequency : "daily",
      run_at_times: taskTimes(task),
      days_of_week: numberList(task.days_of_week, task.day_of_week, 0, 6, [1]),
      days_of_month: numberList(task.days_of_month, undefined, 1, 31, [1]),
      enabled: task.enabled !== false,
    });
    setShowDialog(true);
  };

  const addTime = () => {
    setForm(current => {
      const suggestion = SUGGESTED_TIMES.find(time => !current.run_at_times.includes(time));
      if (!suggestion) return current;
      return { ...current, run_at_times: [...current.run_at_times, suggestion] };
    });
  };

  const updateTime = (index, value) => {
    setForm(current => ({
      ...current,
      run_at_times: current.run_at_times.map((time, timeIndex) => timeIndex === index ? value : time),
    }));
  };

  const removeTime = index => {
    setForm(current => ({ ...current, run_at_times: current.run_at_times.filter((_, timeIndex) => timeIndex !== index) }));
  };

  const toggleNumber = (field, value) => {
    setForm(current => {
      const selected = current[field].includes(value);
      const next = selected ? current[field].filter(item => item !== value) : [...current[field], value];
      return { ...current, [field]: next.sort((a, b) => a - b) };
    });
  };

  const save = async () => {
    const times = uniqueSortedTimes(form.run_at_times, false);
    if (times.length === 0 || times.length !== form.run_at_times.length) {
      toast({ title: "Defina horários válidos e sem repetição", variant: "destructive" });
      return;
    }
    if (form.frequency === "weekly" && form.days_of_week.length === 0) {
      toast({ title: "Selecione pelo menos um dia da semana", variant: "destructive" });
      return;
    }
    if (form.frequency === "monthly" && form.days_of_month.length === 0) {
      toast({ title: "Selecione pelo menos um dia do mês", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const normalizedForm = { ...form, run_at_times: times };
      const data = {
        source_id: source.id,
        client_id: source.client_id,
        name: form.name?.trim() || scheduleLabel(normalizedForm),
        frequency: form.frequency,
        // Mantido internamente para compatibilidade. Cada execução publica uma
        // cópia lógica completa e reaproveita no storage o conteúdo já existente.
        backup_mode: "full",
        run_at_times: times,
        days_of_week: form.frequency === "weekly" ? form.days_of_week : [],
        days_of_month: form.frequency === "monthly" ? form.days_of_month : [],
        run_at_time: times[0],
        day_of_week: form.frequency === "weekly" ? form.days_of_week[0] : null,
        enabled: form.enabled,
        next_run_at: null,
      };
      if (editTask) {
        await base44.entities.SaaSBackupTask.update(editTask.id, data);
        toast({ title: "Rotina atualizada", description: "Os novos dias e horários serão reagendados automaticamente." });
      } else {
        await base44.entities.SaaSBackupTask.create(data);
        toast({ title: "Rotina criada", description: "A primeira execução acontecerá no próximo horário selecionado." });
      }
      setShowDialog(false);
      onChanged();
    } catch (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (task, enabled) => {
    try {
      await base44.entities.SaaSBackupTask.update(task.id, { enabled, next_run_at: null });
      onChanged();
    } catch (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    }
  };

  const remove = async task => {
    if (!confirm(`Excluir a rotina "${task.name}"?`)) return;
    try {
      await base44.entities.SaaSBackupTask.delete(task.id);
      toast({ title: "Rotina excluída" });
      onChanged();
    } catch (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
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
          {tasks.map(task => (
            <div key={task.id} className="flex items-center gap-2 rounded-md border px-2.5 py-2">
              <Switch checked={task.enabled !== false} onCheckedChange={value => toggle(task, value)} className="scale-90" aria-label="Ativar rotina" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground truncate">{task.name}</p>
                <p className="text-[11px] text-foreground/50 truncate">
                  {scheduleLabel(task)} • próxima: {task.next_run_at ? new Date(task.next_run_at).toLocaleString("pt-BR") : "agendando…"}
                </p>
              </div>
              <span className={`text-[11px] shrink-0 ${LAST_RUN_STYLES[task.last_run_status] || ""}`}>
                {LAST_RUN_LABEL[task.last_run_status] || ""}
              </span>
              <Button size="sm" variant="ghost" className="h-6 w-6 p-0 shrink-0" onClick={() => openEdit(task)} aria-label="Editar rotina">
                <Pencil className="w-3 h-3" />
              </Button>
              <Button size="sm" variant="ghost" className="h-6 w-6 p-0 shrink-0 text-red-500" onClick={() => remove(task)} aria-label="Excluir rotina">
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {showDialog && form && (
        <Dialog open onOpenChange={() => setShowDialog(false)}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editTask ? "Editar Rotina" : "Nova Rotina de Backup"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label className="text-xs">Nome (opcional)</Label>
                <Input
                  placeholder="ex: Backup diário — manhã e noite"
                  value={form.name}
                  onChange={event => setForm(current => ({ ...current, name: event.target.value }))}
                />
              </div>
              <div>
                <Label className="text-xs">Frequência *</Label>
                <Select value={form.frequency} onValueChange={value => setForm(current => ({ ...current, frequency: value }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FREQ.map(frequency => <SelectItem key={frequency.value} value={frequency.value}>{frequency.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              {form.frequency === "weekly" && (
                <div>
                  <Label className="text-xs">Dias da semana *</Label>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 mt-1.5">
                    {WEEKDAYS.map((day, index) => {
                      const selected = form.days_of_week.includes(index);
                      return (
                        <button
                          key={day.short}
                          type="button"
                          title={day.long}
                          aria-pressed={selected}
                          onClick={() => toggleNumber("days_of_week", index)}
                          className={`h-9 rounded-md border text-xs font-medium transition-colors ${selected ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background text-foreground hover:bg-secondary"}`}
                        >
                          {day.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {form.frequency === "monthly" && (
                <div>
                  <Label className="text-xs">Dias do mês *</Label>
                  <div className="grid grid-cols-7 gap-1.5 mt-1.5">
                    {MONTH_DAYS.map(day => {
                      const selected = form.days_of_month.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleNumber("days_of_month", day)}
                          className={`h-8 rounded-md border text-xs font-medium transition-colors ${selected ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background text-foreground hover:bg-secondary"}`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-foreground/40 mt-1.5">Dias inexistentes em meses mais curtos são ignorados.</p>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-3">
                  <Label className="text-xs">Horários (Brasília) *</Label>
                  <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={addTime} disabled={form.run_at_times.length >= SUGGESTED_TIMES.length}>
                    <Plus className="w-3 h-3 mr-1" /> Adicionar horário
                  </Button>
                </div>
                <div className="space-y-2 mt-1.5">
                  {form.run_at_times.map((time, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <Input
                        type="time"
                        value={time}
                        onChange={event => updateTime(index, event.target.value)}
                        aria-label={`Horário ${index + 1}`}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-9 w-9 p-0 text-red-500 shrink-0"
                        onClick={() => removeTime(index)}
                        disabled={form.run_at_times.length === 1}
                        aria-label={`Remover horário ${index + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
                Cada execução cria um ponto de restauração completo. Arquivos já existentes são reaproveitados no storage, evitando cópias físicas desnecessárias.
              </div>

              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <Label className="text-xs">Rotina ativa</Label>
                  <p className="text-xs text-foreground/40">Rotinas pausadas não são executadas</p>
                </div>
                <Switch checked={form.enabled} onCheckedChange={value => setForm(current => ({ ...current, enabled: value }))} />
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

