import React, { useMemo, useState } from "react";
import { CalendarDays, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { format } from "date-fns";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { holidayScopeLabel, nationalHolidaysForYear } from "@/utils/agendaHolidays";

const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

function emptyForm() {
  return { name: "", date: "", holiday_type: "state", state_code: "SP", city: "", recurs_annually: true, notes: "" };
}

function displayDate(value) {
  if (!value) return "";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isFinite(date.getTime()) ? format(date, "dd/MM/yyyy") : String(value);
}

export default function HolidayManager({ manualHolidays, loading, canEdit = true, onRefresh, onClose }) {
  const { user } = useAuth();
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState("");
  const [saving, setSaving] = useState(false);
  const currentYear = new Date().getFullYear();
  const national = useMemo(() => nationalHolidaysForYear(currentYear), [currentYear]);
  const fieldClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

  const reset = () => { setForm(emptyForm()); setEditingId(""); };
  const edit = (holiday) => {
    setEditingId(holiday.id);
    setForm({ name: holiday.name || "", date: String(holiday.date || "").slice(0, 10), holiday_type: holiday.holiday_type || "state", state_code: holiday.state_code || "SP", city: holiday.city || "", recurs_annually: holiday.recurs_annually !== false, notes: holiday.notes || "" });
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || !form.date || !form.state_code || (form.holiday_type === "municipal" && !form.city.trim())) {
      toast({ title: "Preencha os campos obrigatórios", description: "Feriados municipais também precisam da cidade.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(), date: form.date, holiday_type: form.holiday_type,
      state_code: form.state_code, city: form.holiday_type === "municipal" ? form.city.trim() : "",
      recurs_annually: form.recurs_annually, color: form.holiday_type === "municipal" ? "#9333ea" : "#7c3aed",
      notes: form.notes.trim(), created_by_email: user?.email || "",
    };
    try {
      if (editingId) await base44.entities.AgendaHoliday.update(editingId, payload);
      else await base44.entities.AgendaHoliday.create(payload);
      await onRefresh();
      reset();
      toast({ title: editingId ? "Feriado atualizado" : "Feriado adicionado" });
    } catch (error) {
      toast({ title: "Erro ao salvar feriado", description: error.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const remove = async (holiday) => {
    if (!window.confirm(`Excluir o feriado “${holiday.name}”?`)) return;
    setSaving(true);
    try {
      await base44.entities.AgendaHoliday.delete(holiday.id);
      if (editingId === holiday.id) reset();
      await onRefresh();
      toast({ title: "Feriado excluído" });
    } catch (error) { toast({ title: "Erro ao excluir feriado", description: error.message, variant: "destructive" }); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-3 backdrop-blur-sm" onClick={() => !saving && onClose()}>
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div><h2 className="flex items-center gap-2 font-heading text-lg font-bold text-foreground"><CalendarDays className="h-5 w-5 text-amber-600" />Feriados da agenda</h2><p className="mt-1 text-xs text-foreground/50">Nacionais automáticos e datas estaduais ou municipais administradas pelo SENTIX.</p></div>
          <button type="button" onClick={onClose} disabled={saving} className="rounded-md p-2 text-foreground/45 hover:bg-secondary"><X className="h-5 w-5" /></button>
        </div>
        <div className={`grid min-h-0 flex-1 overflow-y-auto ${canEdit ? "lg:grid-cols-[minmax(0,1fr)_380px] lg:overflow-hidden" : ""}`}>
          <div className="space-y-5 overflow-y-auto p-5">
            <section>
              <h3 className="mb-3 text-sm font-bold text-foreground">Feriados nacionais · {currentYear}</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {national.map((holiday) => <div key={holiday.id} className="flex items-center gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" /><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-foreground">{holiday.name}</div><div className="text-xs text-foreground/45">{displayDate(holiday.date)} · Nacional</div></div></div>)}
              </div>
            </section>
            <section>
              <h3 className="mb-3 text-sm font-bold text-foreground">Estaduais e municipais</h3>
              {loading ? <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> : manualHolidays.length === 0 ? <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-foreground/40">Nenhum feriado local cadastrado.</div> : <div className="space-y-2">{manualHolidays.map((holiday) => <div key={holiday.id} className="flex flex-col gap-3 rounded-xl border border-border p-3 sm:flex-row sm:items-center"><span className="h-9 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: holiday.color || "#7c3aed" }} /><div className="min-w-0 flex-1"><div className="truncate text-sm font-bold text-foreground">{holiday.name}</div><div className="mt-0.5 text-xs text-foreground/45">{displayDate(holiday.date)} · {holidayScopeLabel(holiday)}{holiday.recurs_annually !== false ? " · repete anualmente" : ""}</div></div>{canEdit && <div className="flex shrink-0 gap-1"><button type="button" onClick={() => edit(holiday)} className="rounded-md p-2 text-foreground/45 hover:bg-secondary hover:text-primary" title="Editar"><Pencil className="h-4 w-4" /></button><button type="button" onClick={() => remove(holiday)} className="rounded-md p-2 text-foreground/35 hover:bg-destructive/10 hover:text-destructive" title="Excluir"><Trash2 className="h-4 w-4" /></button></div>}</div>)}</div>}
            </section>
          </div>
          {canEdit && <aside className="border-t border-border bg-secondary/10 p-5 lg:overflow-y-auto lg:border-l lg:border-t-0">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-foreground"><Plus className="h-4 w-4 text-primary" />{editingId ? "Editar feriado" : "Adicionar feriado local"}</h3>
            <form onSubmit={save} className="space-y-4">
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Nome *</label><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className={fieldClass} placeholder="Ex.: Aniversário da cidade" /></div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Data de referência *</label><input type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} className={fieldClass} /></div>
              <div className="grid grid-cols-2 gap-3"><div><label className="mb-1 block text-xs font-semibold text-foreground/65">Abrangência *</label><select value={form.holiday_type} onChange={(event) => setForm((current) => ({ ...current, holiday_type: event.target.value, city: event.target.value === "state" ? "" : current.city }))} className={fieldClass}><option value="state">Estadual</option><option value="municipal">Municipal</option></select></div><div><label className="mb-1 block text-xs font-semibold text-foreground/65">UF *</label><select value={form.state_code} onChange={(event) => setForm((current) => ({ ...current, state_code: event.target.value }))} className={fieldClass}>{UFS.map((uf) => <option key={uf}>{uf}</option>)}</select></div></div>
              {form.holiday_type === "municipal" && <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Município *</label><input value={form.city} onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))} className={fieldClass} placeholder="Ex.: Campinas" /></div>}
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3"><input type="checkbox" checked={form.recurs_annually} onChange={(event) => setForm((current) => ({ ...current, recurs_annually: event.target.checked }))} className="mt-0.5" /><span><span className="block text-xs font-semibold text-foreground">Repetir anualmente</span><span className="mt-0.5 block text-[11px] leading-relaxed text-foreground/45">Desative para datas válidas somente no ano informado.</span></span></label>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Observação</label><textarea value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} rows={3} className={`${fieldClass} resize-none`} /></div>
              <div className="flex justify-end gap-2 border-t border-border pt-4">{editingId && <button type="button" onClick={reset} className="rounded-md border border-border px-3 py-2 text-sm text-foreground/60">Cancelar edição</button>}<button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{editingId ? "Atualizar" : "Adicionar"}</button></div>
            </form>
          </aside>}
        </div>
      </div>
    </div>
  );
}