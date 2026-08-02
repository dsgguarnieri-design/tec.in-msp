import React, { useCallback, useEffect, useMemo, useState } from "react";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, Columns3, ExternalLink, List, Loader2, MapPin, Plus, RefreshCw, Trash2, Unplug, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import AgendaWorkspace from "@/components/tecin/agenda/AgendaWorkspace";

const WEEK_DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function toInputDate(value) {
  if (!value) return "";
  return value.slice(0, 16);
}

function defaultEventForm(day = new Date()) {
  const start = new Date(day);
  start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const localValue = (date) => {
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  };
  return { subject: "", start: localValue(start), end: localValue(end), location: "", body: "", reminder_minutes: 15 };
}

function EventModal({ event, day, saving, onSave, onDelete, onConvert, onClose }) {
  const [form, setForm] = useState(() => event ? {
    subject: event.subject || "",
    start: toInputDate(event.start),
    end: toInputDate(event.end),
    location: event.location || "",
    body: event.body || event.body_preview || "",
    reminder_minutes: 15,
  } : defaultEventForm(day));

  const fieldClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4" onClick={() => !saving && onClose()}>
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border p-5">
          <h2 className="font-heading text-lg font-bold text-foreground">{event ? "Editar compromisso" : "Novo compromisso"}</h2>
          <button onClick={onClose} disabled={saving} className="rounded-md p-1.5 hover:bg-secondary"><X className="h-5 w-5 text-foreground/50" /></button>
        </div>
        <form onSubmit={e => { e.preventDefault(); onSave(form); }} className="space-y-4 p-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground/70">Título *</label>
            <input value={form.subject} onChange={e => setForm(prev => ({ ...prev, subject: e.target.value }))} className={fieldClass} autoFocus disabled={saving} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground/70">Início *</label>
              <input type="datetime-local" value={form.start} onChange={e => setForm(prev => ({ ...prev, start: e.target.value }))} className={fieldClass} disabled={saving} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground/70">Término *</label>
              <input type="datetime-local" value={form.end} onChange={e => setForm(prev => ({ ...prev, end: e.target.value }))} className={fieldClass} disabled={saving} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground/70">Local</label>
            <input value={form.location} onChange={e => setForm(prev => ({ ...prev, location: e.target.value }))} className={fieldClass} disabled={saving} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground/70">Descrição</label>
            <textarea value={form.body} onChange={e => setForm(prev => ({ ...prev, body: e.target.value }))} rows={4} className={`${fieldClass} resize-none`} disabled={saving} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <div className="flex gap-2">
              {event?.web_link && (
                <a href={event.web_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-foreground/70 hover:border-primary hover:text-primary">
                  <ExternalLink className="h-4 w-4" /> Outlook
                </a>
              )}
              {event && (
                <button type="button" onClick={() => onDelete(event)} disabled={saving} className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-2 text-sm text-destructive hover:bg-destructive/5">
                  <Trash2 className="h-4 w-4" /> Excluir
                </button>
              )}
              {event && (
                <button type="button" onClick={() => onConvert(event)} disabled={saving} className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/5">
                  <Columns3 className="h-4 w-4" /> Criar cartão
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} disabled={saving} className="rounded-md border border-border px-4 py-2 text-sm text-foreground/70 hover:bg-secondary">Cancelar</button>
              <button type="submit" disabled={saving || !form.subject.trim()} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Salvar no Outlook
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Agenda() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [connection, setConnection] = useState({ loading: true, connected: false });
  const [events, setEvents] = useState([]);
  const [month, setMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState(new Date());
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState(null);
  const [view, setView] = useState("board");

  const range = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 0 });
    return { start, end, days: eachDayOfInterval({ start, end }) };
  }, [month]);

  const loadStatus = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const response = await base44.functions.invoke("outlookCalendar", { action: "status" });
      if (response.data?.error) throw new Error(response.data.error);
      setConnection({ loading: false, ...response.data });
    } catch (error) {
      setConnection({ loading: false, connected: false, last_error: error.message });
    }
  }, [isAdmin]);

  const loadEvents = useCallback(async () => {
    if (!connection.connected) return;
    setLoading(true);
    try {
      const response = await base44.functions.invoke("outlookCalendar", {
        action: "listEvents",
        start: range.start.toISOString(),
        end: range.end.toISOString(),
      });
      if (response.data?.error) throw new Error(response.data.error);
      setEvents(response.data?.events || []);
    } catch (error) {
      toast({ title: "Erro ao sincronizar agenda", description: error.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [connection.connected, range.start, range.end]);

  useEffect(() => { loadStatus(); }, [loadStatus]);
  useEffect(() => { loadEvents(); }, [loadEvents]);

  useEffect(() => {
    const handleOAuth = async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "outlook_calendar_oauth_error") {
        setConnecting(false);
        toast({ title: "Conexão cancelada", description: event.data.error, variant: "destructive" });
        return;
      }
      if (event.data?.type !== "outlook_calendar_oauth_callback") return;
      try {
        const response = await base44.functions.invoke("outlookCalendar", {
          action: "exchangeCode",
          code: event.data.code,
          state: event.data.state,
          redirect_uri: `${window.location.origin}/oauth-callback`,
        });
        if (response.data?.error) throw new Error(response.data.error);
        toast({ title: "Outlook conectado", description: response.data.account_email || "Agenda sincronizada com sucesso." });
        await loadStatus();
      } catch (error) {
        toast({ title: "Erro ao conectar Outlook", description: error.message, variant: "destructive" });
      } finally {
        setConnecting(false);
      }
    };
    window.addEventListener("message", handleOAuth);
    return () => window.removeEventListener("message", handleOAuth);
  }, [loadStatus]);

  const connectOutlook = async () => {
    setConnecting(true);
    try {
      const response = await base44.functions.invoke("outlookCalendar", { action: "getAuthUrl", redirect_uri: `${window.location.origin}/oauth-callback` });
      if (response.data?.error) throw new Error(response.data.error);
      const popup = window.open(response.data.auth_url, "outlook_calendar_oauth", "width=620,height=760");
      if (!popup) throw new Error("Permita pop-ups para conectar a conta Microsoft.");
    } catch (error) {
      setConnecting(false);
      toast({ title: "Erro ao iniciar conexão", description: error.message, variant: "destructive" });
    }
  };

  const saveEvent = async (form) => {
    setSaving(true);
    try {
      const response = await base44.functions.invoke("outlookCalendar", {
        action: modal?.event ? "updateEvent" : "createEvent",
        event_id: modal?.event?.id,
        event: form,
      });
      if (response.data?.error) throw new Error(response.data.error);
      toast({ title: modal?.event ? "Compromisso atualizado" : "Compromisso criado", description: "A alteração foi sincronizada com o Outlook." });
      setModal(null);
      await loadEvents();
    } catch (error) {
      toast({ title: "Erro ao salvar compromisso", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async (event) => {
    if (!window.confirm(`Excluir o compromisso “${event.subject}” do Outlook?`)) return;
    setSaving(true);
    try {
      const response = await base44.functions.invoke("outlookCalendar", { action: "deleteEvent", event_id: event.id });
      if (response.data?.error) throw new Error(response.data.error);
      setModal(null);
      await loadEvents();
      toast({ title: "Compromisso excluído", description: "O evento foi removido do Outlook." });
    } catch (error) {
      toast({ title: "Erro ao excluir compromisso", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const convertEventToCard = async (event) => {
    setSaving(true);
    try {
      const duplicates = await base44.entities.AgendaCard.filter({ outlook_event_id: event.id }, "-created_date", 1).catch(() => []);
      if (duplicates.length) {
        throw new Error("Este compromisso já foi transformado em cartão.");
      }

      await base44.functions.invoke("agendaBoard", { action: "bootstrap" });
      const boards = (await base44.entities.AgendaBoard.list("position", 100)).filter((board) => !board.is_archived);
      const board = boards[0];
      if (!board) throw new Error("Não foi possível localizar um quadro administrativo.");
      const columns = (await base44.entities.AgendaColumn.filter({ board_id: board.id }, "position", 100)).filter((column) => !column.is_archived);
      const column = columns[0];
      if (!column) throw new Error("O quadro não possui uma coluna disponível.");

      const response = await base44.functions.invoke("agendaBoard", {
        action: "createCard",
        card: {
          board_id: board.id,
          column_id: column.id,
          title: event.subject || "Compromisso do Outlook",
          description: event.body || event.body_preview || "",
          location: event.location || "",
          start_at: event.start || "",
          end_at: event.end || "",
          due_at: event.end || event.start || "",
          priority: "Média",
          recurrence: "none",
          outlook_sync_enabled: true,
          outlook_event_id: event.id,
          outlook_web_link: event.web_link || "",
          outlook_sync_status: "synced",
          outlook_last_sync_at: new Date().toISOString(),
        },
      });
      if (response.data?.error) throw new Error(response.data.error);
      setModal(null);
      setView("board");
      toast({ title: "Cartão criado", description: "O compromisso foi adicionado ao quadro administrativo sem duplicar o evento do Outlook." });
    } catch (error) {
      toast({ title: "Erro ao criar cartão", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm("Desconectar a agenda do Outlook deste administrador?")) return;
    await base44.functions.invoke("outlookCalendar", { action: "disconnect" });
    setEvents([]);
    await loadStatus();
  };

  const selectedEvents = events.filter(event => event.start && isSameDay(new Date(event.start), selectedDay));

  if (!isAdmin) {
    return <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-foreground/60">Agenda disponível somente para administradores.</div>;
  }

  if (connection.loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;
  }

  return (
    <div>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-1 font-mono-tech text-xs tracking-widest text-primary">ADMINISTRAÇÃO</div>
          <h1 className="font-heading text-2xl font-bold text-foreground">Agenda Administrativa</h1>
          <p className="mt-1 text-sm text-foreground/50">Planejamento em quadros, calendário, lista e integração com o Outlook.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-1">
            {[
              { id: "board", label: "Quadro", icon: Columns3 },
              { id: "calendar", label: "Calendário", icon: CalendarDays },
              { id: "list", label: "Lista", icon: List },
              { id: "outlook", label: "Outlook", icon: RefreshCw },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.id} type="button" onClick={() => setView(item.id)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${view === item.id ? "bg-primary text-white shadow-sm" : "text-foreground/55 hover:bg-secondary hover:text-foreground"}`}>
                  <Icon className="h-3.5 w-3.5" /><span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </div>
          {view === "outlook" && connection.connected && (
            <>
            <button onClick={loadEvents} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-foreground/70 hover:border-primary hover:text-primary disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Sincronizar
            </button>
            <button onClick={() => setModal({ day: selectedDay })} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90">
              <Plus className="h-4 w-4" /> Novo compromisso
            </button>
            </>
          )}
        </div>
      </div>

      {view !== "outlook" ? (
        <AgendaWorkspace view={view} />
      ) : !connection.connected ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-blue-500/10"><CalendarDays className="h-7 w-7 text-blue-600" /></div>
          <h2 className="font-heading text-lg font-bold text-foreground">Conectar calendário do Outlook</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-foreground/55">Autorize o SENTIX IA a visualizar e gerenciar os compromissos do calendário Microsoft 365 desta conta administrativa.</p>
          {connection.last_error && <p className="mx-auto mt-3 max-w-lg rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{connection.last_error}</p>}
          <button onClick={connectOutlook} disabled={connecting} className="mt-5 inline-flex items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />} Conectar Microsoft 365
          </button>
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3">
            <div className="min-w-0">
              <div className="text-xs text-foreground/45">Conta conectada</div>
              <div className="truncate text-sm font-semibold text-foreground">{connection.account_name || connection.account_email}</div>
              {connection.account_name && <div className="truncate text-xs text-foreground/50">{connection.account_email}</div>}
            </div>
            <button onClick={disconnect} className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs text-destructive hover:bg-destructive/5"><Unplug className="h-4 w-4" /> Desconectar</button>
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border p-4">
                <button onClick={() => setMonth(subMonths(month, 1))} className="rounded-md p-2 hover:bg-secondary"><ChevronLeft className="h-5 w-5 text-foreground/60" /></button>
                <button onClick={() => { setMonth(new Date()); setSelectedDay(new Date()); }} className="font-heading text-lg font-bold capitalize text-foreground">{format(month, "MMMM 'de' yyyy", { locale: ptBR })}</button>
                <button onClick={() => setMonth(addMonths(month, 1))} className="rounded-md p-2 hover:bg-secondary"><ChevronRight className="h-5 w-5 text-foreground/60" /></button>
              </div>
              <div className="grid grid-cols-7 border-b border-border bg-secondary/20">
                {WEEK_DAYS.map(day => <div key={day} className="px-1 py-2 text-center text-[11px] font-semibold text-foreground/50">{day}</div>)}
              </div>
              <div className="grid grid-cols-7">
                {range.days.map(day => {
                  const dayEvents = events.filter(event => event.start && isSameDay(new Date(event.start), day));
                  const selected = isSameDay(day, selectedDay);
                  return (
                    <button key={day.toISOString()} onClick={() => setSelectedDay(day)} onDoubleClick={() => setModal({ day })} className={`min-h-[92px] border-b border-r border-border p-1.5 text-left transition-colors hover:bg-secondary/30 ${selected ? "bg-primary/5 ring-1 ring-inset ring-primary/30" : ""}`}>
                      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${isSameDay(day, new Date()) ? "bg-primary text-white" : isSameMonth(day, month) ? "text-foreground" : "text-foreground/30"}`}>{format(day, "d")}</span>
                      <div className="mt-1 space-y-1">
                        {dayEvents.slice(0, 3).map(event => <div key={event.id} className="truncate rounded bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-300">{format(new Date(event.start), "HH:mm")} {event.subject}</div>)}
                        {dayEvents.length > 3 && <div className="px-1 text-[10px] text-foreground/45">+{dayEvents.length - 3} compromisso(s)</div>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <aside className="rounded-xl border border-border bg-card p-4">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-foreground/45">Compromissos de</div>
                  <h2 className="font-heading font-bold capitalize text-foreground">{format(selectedDay, "dd 'de' MMMM", { locale: ptBR })}</h2>
                </div>
                <button onClick={() => setModal({ day: selectedDay })} className="rounded-md p-2 text-primary hover:bg-primary/10" title="Novo compromisso"><Plus className="h-5 w-5" /></button>
              </div>
              {loading ? <Loader2 className="mx-auto my-10 h-5 w-5 animate-spin text-primary" /> : selectedEvents.length === 0 ? (
                <div className="py-10 text-center"><CalendarDays className="mx-auto mb-2 h-8 w-8 text-foreground/20" /><p className="text-sm text-foreground/45">Nenhum compromisso.</p></div>
              ) : (
                <div className="space-y-2">
                  {selectedEvents.map(event => (
                    <button key={event.id} onClick={() => setModal({ event })} className="w-full rounded-lg border border-border p-3 text-left hover:border-primary/40 hover:bg-secondary/20">
                      <div className="text-xs font-semibold text-primary">{format(new Date(event.start), "HH:mm")} – {format(new Date(event.end), "HH:mm")}</div>
                      <div className="mt-1 text-sm font-semibold text-foreground">{event.subject}</div>
                      {event.location && <div className="mt-1 flex items-center gap-1 text-xs text-foreground/45"><MapPin className="h-3 w-3" /> {event.location}</div>}
                    </button>
                  ))}
                </div>
              )}
            </aside>
          </div>
        </>
      )}

      {modal && <EventModal event={modal.event} day={modal.day} saving={saving} onSave={saveEvent} onDelete={deleteEvent} onConvert={convertEventToCard} onClose={() => !saving && setModal(null)} />}
    </div>
  );
}
