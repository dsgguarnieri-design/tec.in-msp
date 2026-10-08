import React, { useCallback, useEffect, useMemo, useState } from "react";
import { endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns";
import { AlertTriangle, CalendarDays, Columns3, ExternalLink, Flag, List, Loader2, Pencil, Plus, RefreshCw, Trash2, Unplug, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { usePermission } from "@/hooks/usePermission";
import { toast } from "@/components/ui/use-toast";
import AgendaWorkspace from "@/components/tecin/agenda/AgendaWorkspace";
import HolidayManager from "@/components/tecin/agenda/HolidayManager";
import { buildAgendaHolidays, holidayScopeLabel, holidaysForDate } from "@/utils/agendaHolidays";
import { useIsDemoMode } from "@/contexts/DemoModeContext";

import {isAgendaLimited} from "@/components/tecin/agenda/agendaViewCache";

const PROVIDERS = {
  outlook: { label: "Outlook", company: "Microsoft 365", color: "#2563eb" },
  google: { label: "Google Agenda", company: "Google Workspace", color: "#16a34a" },
};

function toInputDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return String(value).slice(0, 16);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function defaultEventForm(day = new Date(), connectionId = "") {
  const start = new Date(day);
  start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return { subject: "", start: toInputDate(start), end: toInputDate(end), location: "", body: "", reminder_minutes: 15, calendar_connection_id: connectionId };
}

function EventModal({ event, day, connections, holidays, saving, onSave, onDelete, onConvert, onClose }) {
  const [form, setForm] = useState(() => event ? {
    subject: event.subject || "",
    start: toInputDate(event.start),
    end: toInputDate(event.end),
    location: event.location || "",
    body: event.body || event.body_preview || "",
    reminder_minutes: 15,
    calendar_connection_id: event.connection_id || "",
  } : defaultEventForm(day, connections[0]?.id || ""));
  const selected = connections.find((item) => item.id === form.calendar_connection_id);
  const holidayWarnings = holidaysForDate(holidays, form.start);
  const fieldClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 px-4 backdrop-blur-sm" onClick={() => !saving && onClose()}>
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-xl" onClick={(click) => click.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border p-5">
          <div><h2 className="font-heading text-lg font-bold text-foreground">{event ? "Editar compromisso" : "Novo compromisso"}</h2>{event && <div className="mt-1 flex items-center gap-1.5 text-xs text-foreground/50"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: event.source_color }} />{event.source_name}</div>}</div>
          <button onClick={onClose} disabled={saving} className="rounded-md p-1.5 hover:bg-secondary"><X className="h-5 w-5 text-foreground/50" /></button>
        </div>
        <form onSubmit={(submit) => { submit.preventDefault(); onSave(form); }} className="space-y-4 p-5">
          {!event && (
            <div><label className="mb-1 block text-xs font-semibold text-foreground/70">Salvar em *</label><select value={form.calendar_connection_id} onChange={(change) => setForm((current) => ({ ...current, calendar_connection_id: change.target.value }))} className={fieldClass} disabled={saving}><option value="">Selecione uma agenda</option>{connections.map((connection) => <option key={connection.id} value={connection.id}>{connection.connection_label || connection.account_name || connection.account_email} · {PROVIDERS[connection.provider]?.label}</option>)}</select></div>
          )}
          <div><label className="mb-1 block text-xs font-semibold text-foreground/70">Título *</label><input value={form.subject} onChange={(change) => setForm((current) => ({ ...current, subject: change.target.value }))} className={fieldClass} autoFocus disabled={saving} /></div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="mb-1 block text-xs font-semibold text-foreground/70">Início *</label><input type="datetime-local" value={form.start} onChange={(change) => setForm((current) => ({ ...current, start: change.target.value }))} className={fieldClass} disabled={saving} /></div>
            <div><label className="mb-1 block text-xs font-semibold text-foreground/70">Término *</label><input type="datetime-local" value={form.end} onChange={(change) => setForm((current) => ({ ...current, end: change.target.value }))} className={fieldClass} disabled={saving} /></div>
          </div>
          {holidayWarnings.length > 0 && <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><div><div className="font-semibold">Este compromisso cai em feriado.</div>{holidayWarnings.map((holiday) => <div key={holiday.id} className="mt-0.5 text-xs">{holiday.name} · {holidayScopeLabel(holiday)}</div>)}</div></div>}
          <div><label className="mb-1 block text-xs font-semibold text-foreground/70">Local</label><input value={form.location} onChange={(change) => setForm((current) => ({ ...current, location: change.target.value }))} className={fieldClass} disabled={saving} /></div>
          <div><label className="mb-1 block text-xs font-semibold text-foreground/70">Descrição</label><textarea value={form.body} onChange={(change) => setForm((current) => ({ ...current, body: change.target.value }))} rows={4} className={`${fieldClass} resize-none`} disabled={saving} /></div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <div className="flex flex-wrap gap-2">
              {event?.web_link && <a href={event.web_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-foreground/70 hover:border-primary hover:text-primary"><ExternalLink className="h-4 w-4" />{PROVIDERS[event.provider]?.label || "Agenda"}</a>}
              {event && <button type="button" onClick={() => onDelete(event)} disabled={saving} className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-2 text-sm text-destructive hover:bg-destructive/5"><Trash2 className="h-4 w-4" />Excluir</button>}
              {event && <button type="button" onClick={() => onConvert(event)} disabled={saving} className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/5"><Columns3 className="h-4 w-4" />Criar cartão</button>}
            </div>
            <div className="flex gap-2"><button type="button" onClick={onClose} disabled={saving} className="rounded-md border border-border px-4 py-2 text-sm text-foreground/70 hover:bg-secondary">Cancelar</button><button type="submit" disabled={saving || !form.subject.trim() || !form.calendar_connection_id} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50">{saving && <Loader2 className="h-4 w-4 animate-spin" />}Salvar{selected ? ` em ${PROVIDERS[selected.provider]?.label}` : ""}</button></div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Agenda() {
  const { user } = useAuth();
  const { can } = usePermission();
  const isAdmin = user?.role === "admin";
  const canAgenda = can("agenda.read");
  const canAgendaWrite = can("agenda.write");
  const [connections, setConnections] = useState([]);
  const [connectionsLoading, setConnectionsLoading] = useState(true);
  const [events, setEvents] = useState([]);
  const [month, setMonth] = useState(new Date());
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState("");
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState(null);
  const [view, setView] = useState("board");
  const [manualHolidays, setManualHolidays] = useState([]);
  const [holidaysLoading, setHolidaysLoading] = useState(true);
  const [showHolidayManager, setShowHolidayManager] = useState(false);
  const processedStatesRef = React.useRef(new Set());
  const connectionsRetryRef = React.useRef(null);
  const loadConnectionsRef = React.useRef(null);
  const holidaysRetryRef = React.useRef(null);
  const holidaysBusyRef = React.useRef(false);
  const loadHolidaysRef = React.useRef(null);
  const isDemoMode = useIsDemoMode();

  const activeConnections = useMemo(() => connections.filter((item) => item.status === "connected" && item.is_enabled !== false), [connections]);
  const range = useMemo(() => ({ start: startOfWeek(startOfMonth(month), { weekStartsOn: 0 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 0 }) }), [month]);
  const holidays = useMemo(() => buildAgendaHolidays(manualHolidays, new Date(month.getFullYear() - 1, 0, 1), new Date(month.getFullYear() + 1, 11, 31)), [manualHolidays, month]);

  const loadHolidays = useCallback(async () => {
    if (!canAgenda) { setHolidaysLoading(false); return; }
    if (holidaysBusyRef.current) return;
    holidaysBusyRef.current = true;
    setHolidaysLoading(true);
    try {
      const res = await base44.functions.invoke("agendaBoard", { action: "listHolidays" });
      if (res.data?.error) throw new Error(res.data.error);
      setManualHolidays(res.data?.holidays || []);
    } catch (cause) {
      if (isAgendaLimited(cause)) {
        if (!holidaysRetryRef.current) holidaysRetryRef.current = window.setTimeout(() => { holidaysRetryRef.current = null; loadHolidaysRef.current?.(); }, 30000);
      } else toast({ title: "Erro ao carregar feriados locais", description: cause.response?.data?.error || cause.message, variant: "destructive" });
    } finally { holidaysBusyRef.current = false; setHolidaysLoading(false); }
  }, [canAgenda]);
  loadHolidaysRef.current = loadHolidays;
  useEffect(() => () => { if (holidaysRetryRef.current) clearTimeout(holidaysRetryRef.current); }, []);

  const loadConnections = useCallback(async () => {
    if (isDemoMode) {
      setConnections([
        { id: "demo-outlook", provider: "outlook", status: "connected", account_email: "agenda@empresa.exemplo", connection_label: "Outlook Corporativo", account_name: "Outlook Corporativo", color: "#2563eb", is_enabled: true, last_error: "" },
        { id: "demo-google", provider: "google", status: "connected", account_email: "comercial@empresa.exemplo", connection_label: "Google Agenda Comercial", account_name: "Google Agenda Comercial", color: "#16a34a", is_enabled: true, last_error: "" },
      ]);
      setConnectionsLoading(false);
      return;
    }
    try {
      const response = await base44.functions.invoke("calendarHub", { action: "listConnections" });
      if (response.data?.error) throw new Error(response.data.error);
      setConnections(response.data?.connections || []);
    } catch (cause) {
      // Limite de requisições é transitório (rajadas de uso + rotinas de fundo):
      // tenta de novo em silêncio em 30s em vez de exibir erro para o usuário
      if (isAgendaLimited(cause)) {
        if (!connectionsRetryRef.current) connectionsRetryRef.current = window.setTimeout(() => { connectionsRetryRef.current = null; loadConnectionsRef.current?.(); }, 30000);
      } else toast({ title: "Erro ao carregar agendas", description: cause.message, variant: "destructive" });
    } finally { setConnectionsLoading(false); }
  }, [isAdmin, isDemoMode]);
  loadConnectionsRef.current = loadConnections;
  useEffect(() => () => { if (connectionsRetryRef.current) window.clearTimeout(connectionsRetryRef.current); }, []);

  const loadingEventsRef = React.useRef(false);
  const eventsRetryRef = React.useRef(null);
  const loadEventsRef = React.useRef(null);
  const loadEvents = useCallback(async (force = false, connectionId = null) => {
    if (isDemoMode) { setEvents([]); return; }
    if (view === "board") return;
    if (!activeConnections.length) { setEvents([]); return; }
    if (loadingEventsRef.current) return;
    loadingEventsRef.current = true;
    setLoading(true);
    try {
      const response = await base44.functions.invoke("calendarHub", { action: "listEvents", start: range.start.toISOString(), end: range.end.toISOString(), force: force === true, connection_id: connectionId });
      if (response.data?.error) throw new Error(response.data.error);
      if (connectionId) setEvents(current => [...current.filter(item => item.connection_id !== connectionId), ...(response.data?.events || [])]);
      else setEvents(response.data?.events || []);
      if (response.data?.connections) setConnections(response.data.connections);
      if (response.data?.errors?.length) {
        const permanent=response.data.errors.filter(item=>!/rate limit|too many|429/i.test(item.message || ''));
        if(permanent.length) toast({title:"Sincronização parcial",description:permanent.length+" agenda(s) precisam de atenção.",variant:"destructive"});
        if(permanent.length < response.data.errors.length && !eventsRetryRef.current) eventsRetryRef.current=window.setTimeout(()=>{eventsRetryRef.current=null;loadEventsRef.current?.();},60000);
      }
    } catch (cause) {
      if (cause.response?.status === 429 || /rate limit|too many|429/i.test(cause.message)) {
        if(!eventsRetryRef.current) eventsRetryRef.current=window.setTimeout(()=>{eventsRetryRef.current=null;loadEventsRef.current?.();},30000);
      } else toast({ title: "Erro ao sincronizar agendas", description: cause.message, variant: "destructive" });
    } finally { setLoading(false); loadingEventsRef.current = false; }
  }, [activeConnections.length, range.end, range.start, isDemoMode, view]);
  loadEventsRef.current = loadEvents;
  useEffect(()=>()=>{window.clearTimeout(eventsRetryRef.current);},[]);

  useEffect(() => { loadConnections(); }, [loadConnections]);
  useEffect(() => { loadEvents(); }, [loadEvents]);
  useEffect(() => { loadHolidays(); }, [loadHolidays]);

  useEffect(() => {
    const handleOAuth = async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "calendar_hub_oauth_error") {
        setConnecting("");
        toast({ title: "Conexão cancelada", description: event.data.error, variant: "destructive" });
        return;
      }
      if (event.data?.type !== "calendar_hub_oauth_callback") return;
      if (processedStatesRef.current.has(event.data.state)) return;
      processedStatesRef.current.add(event.data.state);
      try {
        const response = await base44.functions.invoke("calendarHub", { action: "exchangeCode", code: event.data.code, state: event.data.state, redirect_uri: `${window.location.origin}/oauth-callback` });
        if (response.data?.error) throw new Error(response.data.error);
        const connected = response.data?.connection;
        toast({ title: `${PROVIDERS[connected?.provider]?.label || "Agenda"} conectado`, description: connected?.account_email || "Sincronização ativada." });
        await loadConnections();
      } catch (cause) {
        toast({ title: "Erro ao conectar agenda", description: cause.message, variant: "destructive" });
      } finally { setConnecting(""); }
    };
    window.addEventListener("message", handleOAuth);
    return () => window.removeEventListener("message", handleOAuth);
  }, [loadConnections]);

  const connectCalendar = async (provider) => {
    setConnecting(provider);
    try {
      const response = await base44.functions.invoke("calendarHub", { action: "getAuthUrl", provider, redirect_uri: `${window.location.origin}/oauth-callback` });
      if (response.data?.error) throw new Error(response.data.error);
      const popup = window.open(response.data.auth_url, `calendar_${provider}_oauth`, "width=620,height=760");
      if (!popup) throw new Error("Permita pop-ups para conectar esta agenda.");
    } catch (cause) {
      setConnecting("");
      toast({ title: "Erro ao iniciar conexão", description: cause.message, variant: "destructive" });
    }
  };

  const saveEvent = async (form) => {
    const conflicts = holidaysForDate(holidays, form.start);
    if (conflicts.length > 0 && !window.confirm(`A data selecionada coincide com ${conflicts.map((holiday) => holiday.name).join(", ")}. Deseja salvar mesmo assim?`)) return;
    setSaving(true);
    try {
      const connectionId = modal?.event?.connection_id || form.calendar_connection_id;
      const response = await base44.functions.invoke("calendarHub", { action: modal?.event ? "updateEvent" : "createEvent", connection_id: connectionId, event_id: modal?.event?.raw_event_id, event: form });
      if (response.data?.error) throw new Error(response.data.error);
      toast({ title: modal?.event ? "Compromisso atualizado" : "Compromisso criado", description: "A agenda externa foi sincronizada." });
      setModal(null);
      await loadEvents();
    } catch (cause) { toast({ title: "Erro ao salvar compromisso", description: cause.message, variant: "destructive" }); }
    finally { setSaving(false); }
  };

  const deleteEvent = async (event) => {
    if (!window.confirm(`Excluir o compromisso “${event.subject}” de ${event.source_name}?`)) return;
    setSaving(true);
    try {
      const response = await base44.functions.invoke("calendarHub", { action: "deleteEvent", connection_id: event.connection_id, event_id: event.raw_event_id });
      if (response.data?.error) throw new Error(response.data.error);
      setModal(null); await loadEvents(); toast({ title: "Compromisso excluído" });
    } catch (cause) { toast({ title: "Erro ao excluir compromisso", description: cause.message, variant: "destructive" }); }
    finally { setSaving(false); }
  };

  const convertEventToCard = async (event) => {
    setSaving(true);
    try {
      const possible = await base44.entities.AgendaCard.filter({ external_event_id: event.raw_event_id }, "-created_date", 20).catch(() => []);
      if (possible.some((card) => card.calendar_connection_id === event.connection_id)) throw new Error("Este compromisso já foi transformado em cartão.");
      await base44.functions.invoke("agendaBoard", { action: "bootstrap" });
      const board = (await base44.entities.AgendaBoard.list("position", 100)).find((item) => !item.is_archived);
      if (!board) throw new Error("Não foi possível localizar um quadro administrativo.");
      const column = (await base44.entities.AgendaColumn.filter({ board_id: board.id }, "position", 100)).find((item) => !item.is_archived);
      if (!column) throw new Error("O quadro não possui uma coluna disponível.");
      const isOutlook = event.provider === "outlook";
      const response = await base44.functions.invoke("agendaBoard", { action: "createCard", card: {
        board_id: board.id, column_id: column.id, title: event.subject || "Compromisso", description: event.body || event.body_preview || "", location: event.location || "", start_at: event.start || "", end_at: event.end || "", due_at: event.end || event.start || "", priority: "Média", recurrence: "none",
        calendar_connection_id: event.connection_id, calendar_provider: event.provider, external_event_id: event.raw_event_id, external_web_link: event.web_link || "", external_sync_status: "synced", external_last_sync_at: new Date().toISOString(),
        outlook_sync_enabled: isOutlook, outlook_event_id: isOutlook ? event.raw_event_id : "", outlook_web_link: isOutlook ? event.web_link || "" : "", outlook_sync_status: isOutlook ? "synced" : "not_synced",
      } });
      if (response.data?.error) throw new Error(response.data.error);
      setModal(null); setView("board");
      window.localStorage.setItem("sentix-agenda-open-card", response.data.card.id);
      toast({ title: "Cartão criado", description: `Compromisso de ${event.source_name} vinculado ao quadro.` });
    } catch (cause) { toast({ title: "Erro ao criar cartão", description: cause.message, variant: "destructive" }); }
    finally { setSaving(false); }
  };

  const disconnect = async (connection) => {
    if (!window.confirm(`Desconectar “${connection.connection_label || connection.account_email}”?`)) return;
    const response = await base44.functions.invoke("calendarHub", { action: "disconnect", connection_id: connection.id });
    if (response.data?.error) return toast({ title: "Erro ao desconectar", description: response.data.error, variant: "destructive" });
    await loadConnections();
  };

  const renameConnection = async (connection) => {
    const label = window.prompt("Nome para identificar esta agenda", connection.connection_label || connection.account_name || connection.account_email)?.trim();
    if (!label) return;
    const response = await base44.functions.invoke("calendarHub", { action: "updateConnection", connection_id: connection.id, connection_label: label });
    if (response.data?.error) return toast({ title: "Erro ao renomear", description: response.data.error, variant: "destructive" });
    await loadConnections();
  };

  if (!canAgenda) return <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-foreground/60">Você não tem permissão para visualizar a agenda.</div>;

  return (
    <div data-tour="agenda-page">
      <div data-tour="agenda-header" className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div><div className="mb-1 font-mono-tech text-xs tracking-widest text-primary">ADMINISTRAÇÃO</div><h1 className="font-heading text-2xl font-bold text-foreground">Agenda Administrativa</h1><p className="mt-1 text-sm text-foreground/50">Cartões, chamados e todas as agendas externas em um único calendário.</p></div>
        <div data-tour="agenda-controls" className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-1">{[{ id: "board", label: "Quadro", icon: Columns3 }, { id: "calendar", label: "Calendário", icon: CalendarDays }, { id: "list", label: "Lista", icon: List }].map((item) => { const Icon = item.icon; return <button key={item.id} type="button" onClick={() => setView(item.id)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${view === item.id ? "bg-primary text-white shadow-sm" : "text-foreground/55 hover:bg-secondary hover:text-foreground"}`}><Icon className="h-3.5 w-3.5" /><span className="hidden sm:inline">{item.label}</span></button>; })}</div>
          {canAgendaWrite && activeConnections.length > 0 && <button type="button" onClick={() => setModal({ day: new Date() })} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground/65 hover:border-primary hover:text-primary"><Plus className="h-4 w-4" />Compromisso</button>}
          {canAgenda && <button type="button" onClick={() => setShowHolidayManager(true)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground/65 hover:border-amber-500 hover:text-amber-600"><Flag className="h-4 w-4" />Feriados</button>}
          {canAgenda && <button type="button" onClick={() => setView("sync")} className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold transition-colors ${view === "sync" ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground/65 hover:border-primary hover:text-primary"}`}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Sincronização<span className={`h-2 w-2 rounded-full ${activeConnections.length ? "bg-emerald-500" : "bg-foreground/25"}`} /></button>}
        </div>
      </div>

      {view !== "sync" ? (
        <div data-tour="agenda-workspace"><AgendaWorkspace view={view} calendarMonth={month} onCalendarMonthChange={setMonth} externalEvents={events} externalLoading={loading} calendarConnections={activeConnections} holidays={holidays} canEdit={canAgendaWrite} onExternalEventOpen={(event) => setModal({ event })} /></div>
      ) : (
        <div data-tour="agenda-connections" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"><div><h2 className="font-heading text-base font-bold text-foreground">Agendas conectadas</h2><p className="text-xs text-foreground/50">Conecte quantas contas precisar. Cores e nomes identificam cada origem no calendário.</p></div><div className="flex flex-wrap gap-2"><button onClick={() => connectCalendar("outlook")} disabled={Boolean(connecting)} className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{connecting === "outlook" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Outlook</button><button onClick={() => connectCalendar("google")} disabled={Boolean(connecting)} className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{connecting === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Google Agenda</button></div></div>
          {connectionsLoading ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> : connections.length === 0 ? <div className="rounded-xl border border-dashed border-border bg-card/60 p-10 text-center"><CalendarDays className="mx-auto mb-3 h-9 w-9 text-foreground/20" /><h3 className="font-heading font-bold text-foreground">Nenhuma agenda conectada</h3><p className="mt-1 text-sm text-foreground/50">Use os botões acima para adicionar Outlook ou Google Agenda.</p></div> : <div className="grid gap-4 lg:grid-cols-2">{connections.map((connection) => { const provider = PROVIDERS[connection.provider] || PROVIDERS.outlook; return <div key={connection.id} className="rounded-xl border bg-card p-5 shadow-sm" style={{ borderColor: `${connection.color || provider.color}55` }}><div className="flex items-start gap-3"><span className="mt-1 h-10 w-2 shrink-0 rounded-full" style={{ backgroundColor: connection.color || provider.color }} /><div className="min-w-0 flex-1"><div className="text-xs font-semibold uppercase tracking-wide" style={{ color: connection.color || provider.color }}>{provider.company}</div><h3 className="truncate font-heading text-lg font-bold text-foreground">{connection.connection_label || connection.account_name || provider.label}</h3><div className="truncate text-xs text-foreground/50">{connection.account_email || (connection.status === "connecting" ? "Autorização ainda não concluída" : connection.last_error)}</div></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${connection.status === "connected" ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600"}`}>{connection.status === "connected" ? "Ativa" : "Pendente"}</span></div>{connection.last_error && <p className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{connection.last_error}</p>}<div className="mt-4 flex flex-wrap gap-2"><button onClick={() => loadEvents(true, connection.id)} disabled={loading || connection.status !== "connected"} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground/65 hover:border-primary hover:text-primary disabled:opacity-40"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Sincronizar</button><button onClick={() => renameConnection(connection)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-foreground/60 hover:border-primary hover:text-primary"><Pencil className="h-4 w-4" />Identificação</button><button onClick={() => disconnect(connection)} className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/5"><Unplug className="h-4 w-4" />Desconectar</button></div></div>; })}</div>}
        </div>
      )}

      {modal && <EventModal event={modal.event} day={modal.day} connections={activeConnections} holidays={holidays} saving={saving} onSave={saveEvent} onDelete={deleteEvent} onConvert={convertEventToCard} onClose={() => !saving && setModal(null)} />}
      {showHolidayManager && <HolidayManager manualHolidays={manualHolidays} loading={holidaysLoading} canEdit={isAdmin} onRefresh={loadHolidays} onClose={() => setShowHolidayManager(false)} />}
    </div>
  );
}