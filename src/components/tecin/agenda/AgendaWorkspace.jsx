import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle, Archive, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Flag,
  Circle, Clock3, ExternalLink, FileText, Filter, GripVertical, Image as ImageIcon, Link2, ListChecks, Loader2, MapPin,
  LifeBuoy, MessageSquare, MoreHorizontal, Paperclip, Plus, RefreshCw, Search, Tag, Trash2, Upload, User, Video, X,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { holidayScopeLabel, holidaysForDate } from "@/utils/agendaHolidays";
import { useDemoFilter, useIsDemoMode } from "@/contexts/DemoModeContext";

import {readAgendaView,saveAgendaView,isAgendaLimited} from "./agendaViewCache";

const PRIORITY = {
  Baixa: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  "Média": "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  Alta: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  "Crítica": "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
};

const LABEL_COLORS = ["#2563eb", "#7c3aed", "#db2777", "#ea580c", "#16a34a", "#0891b2"];
const WEEK_DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function uid() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function localInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function iso(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : "";
}

function dueState(card) {
  const value = card.due_at || card.end_at;
  if (!value || card.status === "completed") return "none";
  const difference = new Date(value).getTime() - Date.now();
  if (difference < 0) return "overdue";
  if (difference <= 24 * 60 * 60 * 1000) return "soon";
  return "future";
}

function relationName(list, id, fields = ["name"]) {
  const item = list.find((entry) => entry.id === id);
  if (!item) return "";
  return fields.map((field) => item[field]).find(Boolean) || "";
}

function formatFileSize(value) {
  const bytes = Number(value) || 0;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function CardPreview({ card, clients, assets, onOpen, dragHandleProps }) {
  const checklist = card.checklist || [];
  const completed = checklist.filter((item) => item.completed).length;
  const due = dueState(card);
  const clientName = relationName(clients, card.client_id, ["name", "company"]);
  const assetName = relationName(assets, card.asset_id, ["hostname", "name"]);

  return (
    <div className="group rounded-xl border border-border bg-card p-3 shadow-sm transition-shadow hover:shadow-md">
      <div className="mb-2 flex items-start gap-2">
        <button type="button" {...dragHandleProps} className="mt-0.5 shrink-0 cursor-grab rounded p-0.5 text-foreground/25 hover:bg-secondary hover:text-foreground/55 active:cursor-grabbing" aria-label="Mover cartão">
          <GripVertical className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => onOpen(card)} className="min-w-0 flex-1 text-left">
          <div className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{card.title}</div>
        </button>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${PRIORITY[card.priority] || PRIORITY.Média}`}>{card.priority || "Média"}</span>
      </div>

      {(card.labels || []).length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {card.labels.slice(0, 4).map((label) => (
            <span key={label.id || label.name} className="rounded-full px-2 py-0.5 text-[9px] font-semibold text-white" style={{ backgroundColor: label.color || "#64748b" }}>{label.name}</span>
          ))}
        </div>
      )}

      {(clientName || assetName) && (
        <div className="mb-2 space-y-0.5 text-[10px] text-foreground/45">
          {clientName && <div className="truncate">{clientName}</div>}
          {assetName && <div className="truncate">Ativo: {assetName}</div>}
        </div>
      )}

      <button type="button" onClick={() => onOpen(card)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left text-[10px] text-foreground/45">
        {(card.due_at || card.end_at) && (
          <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${due === "overdue" ? "bg-red-500/10 text-red-600" : due === "soon" ? "bg-amber-500/10 text-amber-600" : "bg-secondary"}`}>
            <Clock3 className="h-3 w-3" /> {format(new Date(card.due_at || card.end_at), "dd/MM/yyyy HH:mm")}
          </span>
        )}
        {checklist.length > 0 && <span className="inline-flex items-center gap-1"><ListChecks className="h-3 w-3" /> {completed}/{checklist.length}</span>}
        {(card.attachments || []).length > 0 && <span className="inline-flex items-center gap-1"><Paperclip className="h-3 w-3" /> {card.attachments.length}</span>}
        {(card.assigned_to || []).length > 0 && <span className="inline-flex items-center gap-1"><User className="h-3 w-3" /> {card.assigned_to.length}</span>}
        {(card.external_sync_status === "synced" || card.outlook_sync_status === "synced") && <span className="ml-auto inline-flex items-center gap-1" style={{ color: card.calendar_provider === "google" ? "#16a34a" : "#2563eb" }}><RefreshCw className="h-3 w-3" />{card.calendar_provider === "google" ? "Google" : "Outlook"}</span>}
      </button>
    </div>
  );
}

function CardModal({ card, boardId, defaultColumnId, defaultDay, boards, columns, clients, assets, tickets, admins, calendarConnections, holidays, saving, onSave, onAttachmentsChange, onArchive, onCreateTicket, onOpenTicket, onClose }) {
  const { user } = useAuth();
  const initialBoardId = card?.board_id || boardId;
  const firstColumn = defaultColumnId || columns.find((column) => column.board_id === initialBoardId)?.id || "";
  const defaultStart = defaultDay ? new Date(defaultDay) : null;
  if (defaultStart) defaultStart.setHours(9, 0, 0, 0);
  const defaultEnd = defaultStart ? new Date(defaultStart.getTime() + 60 * 60 * 1000) : null;
  const [form, setForm] = useState(() => ({
    board_id: initialBoardId,
    column_id: card?.column_id || firstColumn,
    title: card?.title || "",
    description: card?.description || "",
    priority: card?.priority || "Média",
    start_at: localInput(card?.start_at || defaultStart),
    end_at: localInput(card?.end_at || defaultEnd),
    due_at: localInput(card?.due_at || defaultEnd),
    location: card?.location || "",
    assigned_to: card?.assigned_to || (user?.email ? [user.email] : []),
    labels: card?.labels || [],
    checklist: card?.checklist || [],
    links: card?.links || [],
    attachments: card?.attachments || [],
    client_id: card?.client_id || "",
    asset_id: card?.asset_id || "",
    support_ticket_id: card?.support_ticket_id || "",
    reminder_minutes: card?.reminder_minutes ?? 1440,
    recurrence: card?.recurrence || "none",
    calendar_connection_id: card?.calendar_connection_id || (card?.outlook_sync_enabled ? calendarConnections.find((item) => item.provider === "outlook")?.id || "" : ""),
  }));
  const holidayWarnings = holidaysForDate(holidays, form.start_at || form.due_at);
  const [labelText, setLabelText] = useState((card?.labels || []).map((label) => label.name).join(", "));
  const [checkText, setCheckText] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [activities, setActivities] = useState([]);
  const [comment, setComment] = useState("");
  const [commenting, setCommenting] = useState(false);
  const [uploadingAttachments, setUploadingAttachments] = useState(false);

  const loadActivities = useCallback(async () => {
    if (!card?.id) return;
    const items = await base44.entities.AgendaActivity.filter({ card_id: card.id }, "-created_date", 100).catch(() => []);
    setActivities(items);
  }, [card?.id]);

  useEffect(() => { loadActivities(); }, [loadActivities]);

  const availableAssets = form.client_id ? assets.filter((asset) => asset.client_id === form.client_id) : assets;
  const availableTickets = form.client_id ? tickets.filter((ticket) => ticket.client_id === form.client_id) : tickets;
  const availableColumns = columns.filter((column) => column.board_id === form.board_id);
  const fieldClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

  const submit = (event) => {
    event.preventDefault();
    const labels = labelText.split(",").map((name) => name.trim()).filter(Boolean).slice(0, 12).map((name, index) => ({ id: form.labels[index]?.id || uid(), name, color: form.labels[index]?.color || LABEL_COLORS[index % LABEL_COLORS.length] }));
    const selectedConnection = calendarConnections.find((item) => item.id === form.calendar_connection_id);
    const connectionChanged = Boolean(card?.calendar_connection_id && card.calendar_connection_id !== form.calendar_connection_id);
    onSave({
      ...form,
      board_id: form.board_id,
      title: form.title.trim(),
      labels,
      start_at: iso(form.start_at),
      end_at: iso(form.end_at),
      due_at: iso(form.due_at),
      calendar_provider: selectedConnection?.provider || card?.calendar_provider || undefined,
      outlook_sync_enabled: selectedConnection?.provider === "outlook",
      ...(connectionChanged ? { external_event_id: "", external_web_link: "", external_sync_status: "not_synced", outlook_event_id: "", outlook_web_link: "", outlook_sync_status: "not_synced" } : {}),
    });
  };

  const addChecklist = () => {
    const text = checkText.trim();
    if (!text) return;
    setForm((current) => ({ ...current, checklist: [...current.checklist, { id: uid(), text, completed: false }] }));
    setCheckText("");
  };

  const addLink = () => {
    const url = linkUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      toast({ title: "Link inválido", description: "Informe um endereço iniciado por http:// ou https://.", variant: "destructive" });
      return;
    }
    setForm((current) => ({ ...current, links: [...current.links, { id: uid(), title: linkTitle.trim() || url, url }] }));
    setLinkTitle("");
    setLinkUrl("");
  };

  const uploadAttachments = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    const remaining = 20 - (form.attachments || []).length;
    if (remaining <= 0) return toast({ title: "Limite de anexos atingido", description: "Cada cartão pode armazenar até 20 anexos.", variant: "destructive" });
    const blocked = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|js|dll)$/i;
    const accepted = files.slice(0, remaining).filter((file) => {
      if (blocked.test(file.name)) {
        toast({ title: "Arquivo não permitido", description: `${file.name}: arquivos executáveis ou scripts não podem ser anexados.`, variant: "destructive" });
        return false;
      }
      if (file.size > 50 * 1024 * 1024) {
        toast({ title: "Arquivo muito grande", description: `${file.name}: o limite é 50 MB por arquivo.`, variant: "destructive" });
        return false;
      }
      return true;
    });
    if (!accepted.length) return;
    setUploadingAttachments(true);
    try {
      const uploaded = [];
      for (const file of accepted) {
        const result = await base44.integrations.Core.UploadFile({ file });
        if (!result?.file_url) throw new Error(`O Base44 não retornou a URL de ${file.name}.`);
        uploaded.push({ id: uid(), file_url: result.file_url, file_name: file.name, file_type: file.type || "application/octet-stream", file_size: file.size, uploaded_at: new Date().toISOString(), uploaded_by: user?.email || "" });
      }
      const next = [...(form.attachments || []), ...uploaded];
      if (card) await onAttachmentsChange(card, next);
      setForm((current) => ({ ...current, attachments: next }));
      toast({
        title: uploaded.length === 1 ? "Anexo adicionado" : `${uploaded.length} anexos adicionados`,
        description: card ? "Os arquivos já foram vinculados ao cartão." : "Os arquivos serão vinculados ao salvar o cartão.",
      });
    } catch (error) {
      toast({ title: "Erro ao enviar anexo", description: error.message, variant: "destructive" });
    } finally { setUploadingAttachments(false); }
  };

  const removeAttachment = async (attachment) => {
    if (!window.confirm(`Remover o anexo “${attachment.file_name}” deste cartão?`)) return;
    const next = (form.attachments || []).filter((item) => item.id !== attachment.id);
    if (!card) {
      setForm((current) => ({ ...current, attachments: next }));
      return;
    }
    setUploadingAttachments(true);
    try {
      await onAttachmentsChange(card, next);
      setForm((current) => ({ ...current, attachments: next }));
      toast({ title: "Anexo removido do cartão" });
    } catch (error) { toast({ title: "Erro ao remover anexo", description: error.message, variant: "destructive" }); }
    finally { setUploadingAttachments(false); }
  };

  const sendComment = async () => {
    if (!card?.id || !comment.trim()) return;
    setCommenting(true);
    try {
      const response = await base44.functions.invoke("agendaBoard", { action: "comment", card_id: card.id, content: comment });
      if (response.data?.error) throw new Error(response.data.error);
      setComment("");
      await loadActivities();
    } catch (error) {
      toast({ title: "Erro ao comentar", description: error.message, variant: "destructive" });
    } finally {
      setCommenting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-2 backdrop-blur-sm sm:p-5" onClick={() => !saving && !uploadingAttachments && onClose()}>
      <div className="flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-widest text-primary">{card ? "Cartão" : "Novo cartão"}</div>
            <h2 className="truncate font-heading text-lg font-bold text-foreground">{card?.title || "Planejar atividade"}</h2>
          </div>
          <button type="button" onClick={onClose} disabled={saving || uploadingAttachments} className="rounded-md p-2 hover:bg-secondary disabled:opacity-40"><X className="h-5 w-5" /></button>
        </div>

        <form onSubmit={submit} className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_320px] lg:overflow-hidden">
          <div className="space-y-5 p-5 lg:overflow-y-auto">
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground/65">Título *</label>
              <input autoFocus value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className={fieldClass} disabled={saving} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground/65">Descrição</label>
              <textarea value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} rows={5} className={`${fieldClass} resize-y`} disabled={saving} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Quadro</label><select value={form.board_id} onChange={(event) => { const nextBoardId = event.target.value; const nextColumn = columns.find((column) => column.board_id === nextBoardId); setForm((current) => ({ ...current, board_id: nextBoardId, column_id: nextColumn?.id || "" })); }} className={fieldClass}>{boards.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Coluna</label><select value={form.column_id} onChange={(event) => setForm((current) => ({ ...current, column_id: event.target.value }))} className={fieldClass}>{availableColumns.map((column) => <option key={column.id} value={column.id}>{column.name}</option>)}</select></div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Prioridade</label><select value={form.priority} onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))} className={fieldClass}>{Object.keys(PRIORITY).map((item) => <option key={item}>{item}</option>)}</select></div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Responsável</label><select value={form.assigned_to[0] || ""} onChange={(event) => setForm((current) => ({ ...current, assigned_to: event.target.value ? [event.target.value] : [] }))} className={fieldClass}><option value="">Não atribuído</option>{admins.map((admin) => <option key={admin.id || admin.email} value={admin.email}>{admin.full_name || admin.display_name || admin.email}</option>)}</select></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Início</label><input type="datetime-local" value={form.start_at} onChange={(event) => setForm((current) => ({ ...current, start_at: event.target.value }))} className={fieldClass} /></div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Término</label><input type="datetime-local" value={form.end_at} onChange={(event) => setForm((current) => ({ ...current, end_at: event.target.value }))} className={fieldClass} /></div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Prazo</label><input type="datetime-local" value={form.due_at} onChange={(event) => setForm((current) => ({ ...current, due_at: event.target.value }))} className={fieldClass} /></div>
            </div>
            {holidayWarnings.length > 0 && <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><div><div className="font-semibold">A data deste cartão coincide com feriado.</div>{holidayWarnings.map((holiday) => <div key={holiday.id} className="mt-0.5 text-xs">{holiday.name} · {holidayScopeLabel(holiday)}</div>)}</div></div>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Empresa relacionada</label><select value={form.client_id} onChange={(event) => setForm((current) => ({ ...current, client_id: event.target.value, asset_id: "", support_ticket_id: "" }))} className={fieldClass}><option value="">Nenhuma</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name || client.company}</option>)}</select></div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Ativo relacionado</label><select value={form.asset_id} onChange={(event) => setForm((current) => ({ ...current, asset_id: event.target.value }))} className={fieldClass}><option value="">Nenhum</option>{availableAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.hostname}</option>)}</select></div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Chamado relacionado</label><select value={form.support_ticket_id} onChange={(event) => setForm((current) => ({ ...current, support_ticket_id: event.target.value }))} className={fieldClass}><option value="">Nenhum</option>{availableTickets.map((ticket) => <option key={ticket.id} value={ticket.id}>{ticket.ticket_number || ticket.id} — {ticket.subject}</option>)}</select>{card && form.support_ticket_id ? <button type="button" onClick={() => onOpenTicket(form.support_ticket_id)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"><LifeBuoy className="h-3.5 w-3.5" />Abrir chamado vinculado</button> : card ? <button type="button" onClick={() => onCreateTicket(card)} disabled={saving || !card.client_id} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-40" title={!card.client_id ? "Selecione uma empresa e salve o cartão primeiro" : "Transformar em chamado"}><LifeBuoy className="h-3.5 w-3.5" />Transformar cartão em chamado</button> : <p className="mt-1 text-[10px] text-foreground/40">Salve o cartão para poder transformá-lo em chamado.</p>}</div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Local</label><input value={form.location} onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))} className={fieldClass} /></div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground/65"><Tag className="mr-1 inline h-3.5 w-3.5" />Etiquetas</label>
              <input value={labelText} onChange={(event) => setLabelText(event.target.value)} placeholder="Ex.: Comercial, Urgente, Visita" className={fieldClass} />
              <p className="mt-1 text-[10px] text-foreground/40">Separe as etiquetas por vírgula.</p>
            </div>

            <section className="rounded-xl border border-border p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-foreground"><ListChecks className="h-4 w-4 text-primary" />Checklist</h3>
              <div className="space-y-2">
                {form.checklist.map((item) => (
                  <div key={item.id} className="flex items-center gap-2">
                    <button type="button" onClick={() => setForm((current) => ({ ...current, checklist: current.checklist.map((entry) => entry.id === item.id ? { ...entry, completed: !entry.completed } : entry) }))} className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${item.completed ? "border-primary bg-primary text-white" : "border-border"}`}>{item.completed && <Check className="h-3.5 w-3.5" />}</button>
                    <span className={`flex-1 text-sm ${item.completed ? "text-foreground/40 line-through" : "text-foreground/75"}`}>{item.text}</span>
                    <button type="button" onClick={() => setForm((current) => ({ ...current, checklist: current.checklist.filter((entry) => entry.id !== item.id) }))} className="rounded p-1 text-foreground/35 hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex gap-2"><input value={checkText} onChange={(event) => setCheckText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addChecklist(); } }} placeholder="Adicionar item..." className={fieldClass} /><button type="button" onClick={addChecklist} className="rounded-md border border-border px-3 text-primary hover:bg-primary/5"><Plus className="h-4 w-4" /></button></div>
            </section>

            <section className="rounded-xl border border-border p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="flex items-center gap-2 text-sm font-bold text-foreground"><Paperclip className="h-4 w-4 text-primary" />Anexos <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-foreground/50">{(form.attachments || []).length}/20</span></h3><p className="mt-1 text-[11px] text-foreground/45">Imagens, vídeos e documentos de até 50 MB por arquivo.</p></div><label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-semibold text-primary hover:border-primary ${uploadingAttachments ? "pointer-events-none opacity-50" : ""}`}><input type="file" multiple className="hidden" onChange={uploadAttachments} disabled={uploadingAttachments || (form.attachments || []).length >= 20} />{uploadingAttachments ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Adicionar arquivos</label></div>
              {(form.attachments || []).length === 0 ? <div className="rounded-lg border border-dashed border-border py-7 text-center text-xs text-foreground/45">Nenhum anexo selecionado.</div> : <div className="grid gap-3 sm:grid-cols-2">{form.attachments.map((attachment) => {
                const isImage = String(attachment.file_type || "").startsWith("image/");
                const isVideo = String(attachment.file_type || "").startsWith("video/");
                return <div key={attachment.id} className="group overflow-hidden rounded-lg border border-border bg-secondary/15">{isImage ? <a href={attachment.file_url} target="_blank" rel="noopener noreferrer"><img src={attachment.file_url} alt={attachment.file_name} className="h-32 w-full bg-secondary/30 object-cover" /></a> : isVideo ? <video src={attachment.file_url} controls preload="metadata" className="h-32 w-full bg-black object-contain" /> : <a href={attachment.file_url} target="_blank" rel="noopener noreferrer" className="flex h-24 items-center justify-center bg-secondary/30 text-primary"><FileText className="h-10 w-10" /></a>}<div className="flex items-center gap-2 p-2.5"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-background text-foreground/45">{isImage ? <ImageIcon className="h-4 w-4" /> : isVideo ? <Video className="h-4 w-4" /> : <FileText className="h-4 w-4" />}</span><a href={attachment.file_url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1"><div className="truncate text-xs font-semibold text-foreground hover:text-primary">{attachment.file_name}</div><div className="text-[10px] text-foreground/40">{formatFileSize(attachment.file_size)}</div></a><button type="button" onClick={() => removeAttachment(attachment)} disabled={uploadingAttachments} className="rounded p-1.5 text-foreground/35 hover:bg-destructive/10 hover:text-destructive" title="Remover anexo"><Trash2 className="h-3.5 w-3.5" /></button></div></div>;
              })}</div>}
            </section>

            <section className="rounded-xl border border-border p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-foreground"><Link2 className="h-4 w-4 text-primary" />Links e anexos externos</h3>
              <div className="space-y-2">{form.links.map((link) => <div key={link.id} className="flex items-center gap-2 rounded-md bg-secondary/40 px-3 py-2"><a href={link.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm text-primary hover:underline">{link.title}</a><button type="button" onClick={() => setForm((current) => ({ ...current, links: current.links.filter((entry) => entry.id !== link.id) }))} className="text-foreground/35 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div>
              <div className="mt-3 grid gap-2 sm:grid-cols-[0.8fr_1.2fr_auto]"><input value={linkTitle} onChange={(event) => setLinkTitle(event.target.value)} placeholder="Nome" className={fieldClass} /><input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://..." className={fieldClass} /><button type="button" onClick={addLink} className="rounded-md border border-border px-3 text-primary hover:bg-primary/5"><Plus className="h-4 w-4" /></button></div>
            </section>
          </div>

          <aside className="space-y-5 border-t border-border bg-secondary/10 p-5 lg:overflow-y-auto lg:border-l lg:border-t-0">
            <section className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
              <label className="mb-1 block text-xs font-semibold text-foreground/65">Sincronizar com agenda externa</label>
              <select value={form.calendar_connection_id} onChange={(event) => setForm((current) => ({ ...current, calendar_connection_id: event.target.value }))} className={fieldClass}>
                <option value="">Somente Agenda Sentix</option>
                {calendarConnections.map((connection) => <option key={connection.id} value={connection.id}>{connection.connection_label || connection.account_name || connection.account_email} · {connection.provider === "google" ? "Google" : "Outlook"}</option>)}
              </select>
              <p className="mt-2 text-xs leading-relaxed text-foreground/50">Cria ou atualiza o compromisso na conta selecionada usando as datas de início e término.</p>
              {(card?.external_web_link || card?.outlook_web_link) && <a href={card.external_web_link || card.outlook_web_link} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"><ExternalLink className="h-3.5 w-3.5" />Abrir na agenda externa</a>}
              {(card?.external_sync_status === "error" || card?.outlook_sync_status === "error") && <p className="mt-2 text-xs text-destructive">{card.external_sync_error || card.outlook_sync_error || "Falha na sincronização."}</p>}
            </section>

            <div className="grid grid-cols-2 gap-3">
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Lembrete</label><select value={form.reminder_minutes} onChange={(event) => setForm((current) => ({ ...current, reminder_minutes: Number(event.target.value) }))} className={fieldClass}><option value={15}>15 minutos</option><option value={60}>1 hora</option><option value={1440}>24 horas</option><option value={2880}>48 horas</option></select></div>
              <div><label className="mb-1 block text-xs font-semibold text-foreground/65">Recorrência</label><select value={form.recurrence} onChange={(event) => setForm((current) => ({ ...current, recurrence: event.target.value }))} className={fieldClass}><option value="none">Não repetir</option><option value="daily">Diária</option><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select></div>
            </div>

            {card && (
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-foreground"><MessageSquare className="h-4 w-4 text-primary" />Atividade</h3>
                <div className="max-h-60 space-y-3 overflow-y-auto pr-1">
                  {activities.length === 0 ? <p className="py-4 text-center text-xs text-foreground/40">Nenhuma atividade registrada.</p> : activities.map((item) => <div key={item.id} className="border-l-2 border-border pl-3"><div className="text-xs text-foreground/70">{item.description}</div><div className="mt-1 text-[10px] text-foreground/35">{item.user_email} · {item.created_date ? format(new Date(item.created_date), "dd/MM/yyyy HH:mm") : ""}</div></div>)}
                </div>
                <div className="mt-3 flex gap-2"><textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={2} placeholder="Adicionar comentário..." className={`${fieldClass} resize-none`} /><button type="button" onClick={sendComment} disabled={commenting || !comment.trim()} className="self-end rounded-md bg-primary p-2.5 text-white disabled:opacity-50">{commenting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}</button></div>
              </section>
            )}
          </aside>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-5 py-4 lg:col-span-2">
            <div>{card && <button type="button" onClick={() => onArchive(card)} disabled={saving || uploadingAttachments} className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm text-destructive hover:bg-destructive/5 disabled:opacity-40"><Archive className="h-4 w-4" />Arquivar</button>}</div>
            <div className="flex gap-2"><button type="button" onClick={onClose} disabled={saving || uploadingAttachments} className="rounded-md border border-border px-4 py-2 text-sm text-foreground/65 hover:bg-secondary disabled:opacity-40">Cancelar</button><button type="submit" disabled={saving || uploadingAttachments || !form.title.trim() || !form.board_id || !form.column_id} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50">{(saving || uploadingAttachments) && <Loader2 className="h-4 w-4 animate-spin" />}Salvar cartão</button></div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AgendaWorkspace({
  view = "board",
  calendarMonth: controlledCalendarMonth,
  onCalendarMonthChange,
  externalEvents = [],
  externalLoading = false,
  calendarConnections = [],
  holidays = [],
  canEdit = true,
  onExternalEventOpen,
}) {
  const { user } = useAuth();
  const [boards, setBoards] = useState([]);
  const [columns, setColumns] = useState([]);
  const [cards, setCards] = useState([]);
  const [clients, setClients] = useState([]);
  const [assets, setAssets] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [boardId, setBoardId] = useState(() => window.localStorage.getItem("sentix-agenda-board") || "");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const restoredAgendaScope = useRef("");
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState(null);
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [clientFilter, setClientFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [sourceFilters, setSourceFilters] = useState({ sentix: true, outlook: true, google: true, holidays: true });
  const [newBoardName, setNewBoardName] = useState("");
  const [showNewBoard, setShowNewBoard] = useState(false);
  const [showNewColumn, setShowNewColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState("");
  const [localCalendarMonth, setLocalCalendarMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState(new Date());
  const bootstrapped = useRef(false);
  const agendaLoadBusy = useRef(false);
  const agendaMetadata = useRef(null);
  const agendaRetryTimer = useRef(null);
  const demoFilter = useDemoFilter();
  const isDemoMode = useIsDemoMode();
  const calendarMonth = controlledCalendarMonth || localCalendarMonth;
  const setCalendarMonth = (value) => {
    const next = typeof value === "function" ? value(calendarMonth) : value;
    setLocalCalendarMonth(next);
    onCalendarMonthChange?.(next);
  };

  const loadData = useCallback(async ({ quiet = false } = {}) => {
    if (agendaLoadBusy.current) return;
    agendaLoadBusy.current = true;
    if (!quiet) setLoading(true);
    try {
      const scope = String(user?.id || '') + ':' + user?.role + ':' + isDemoMode;
      if (restoredAgendaScope.current !== scope) {
        restoredAgendaScope.current = scope;
        agendaMetadata.current = null; bootstrapped.current = false;
        setBoards([]); setColumns([]); setCards([]);
        const snapshot = readAgendaView(user, isDemoMode);
        if (snapshot) {
          setBoards(snapshot.boards || []); setColumns(snapshot.columns || []); setCards(snapshot.cards || []);
          setBoardId(current => snapshot.boards.some(b => b.id === current) ? current : snapshot.boards[0]?.id || '');
          setLoading(false);
        }
      }
      const listRes = await base44.functions.invoke("agendaBoard", { action: "list", demo_filter: demoFilter, is_demo: isDemoMode });
      if (listRes.data?.error) throw new Error(listRes.data.error);
      if (!listRes.data?.success || !Array.isArray(listRes.data.boards)) throw new Error("Resposta inválida da agenda");
      let boardRows = listRes?.data?.boards || [];
      let columnRows = listRes?.data?.columns || [];
      let cardRows = listRes?.data?.cards || [];
      const demoBoardIds = new Set(boardRows.map((board) => board.id));
      columnRows = columnRows.filter((column) => demoBoardIds.has(column.board_id));
      boardRows = boardRows.filter((board) => !board.is_archived);
      if (!boardRows.length && !bootstrapped.current && canEdit) {
        bootstrapped.current = true;
        const response = await base44.functions.invoke("agendaBoard", { action: "bootstrap", is_demo: isDemoMode });
        if (response.data?.error) throw new Error(response.data.error);
        const refresh = await base44.functions.invoke("agendaBoard", { action: "list", demo_filter: demoFilter, is_demo: isDemoMode });
        if (!refresh.data?.success) throw new Error(refresh.data?.error || "Não foi possível carregar o quadro criado");
        boardRows = (refresh?.data?.boards || []).filter((board) => !board.is_archived);
        columnRows = (refresh?.data?.columns || []).filter((column) => boardRows.some((board) => board.id === column.board_id));
        cardRows = refresh?.data?.cards || [];
      }
      setBoards(boardRows);
      setColumns(columnRows.filter((column) => !column.is_archived));
      setCards(cardRows);

      setBoardId((current) => boardRows.some((board) => board.id === current) ? current : boardRows[0]?.id || "");
      saveAgendaView(user, isDemoMode, {boards: boardRows, columns: columnRows, cards: cardRows});
      setLoading(false); setLoadError("");
      const metadataScope = String(user?.id || '') + ':' + user?.role + ':' + isDemoMode;
      const cachedMetadata = agendaMetadata.current;
      const [clientRows, assetRows, ticketRows, userRows] = cachedMetadata?.scope === metadataScope && Date.now() - cachedMetadata.at < 300000 ? cachedMetadata.rows : await Promise.all([
        base44.entities.Client.filter(demoFilter, "name", 500),
        base44.entities.Asset.filter(demoFilter, "hostname", 1000),
        base44.entities.SupportTicket.filter(demoFilter, "-updated_date", 500),
        base44.functions.invoke("listUsers", {}).then((res) => { if(res.data?.error) throw new Error(res.data.error); return res.data?.users || []; }),
      ]);
      if(cachedMetadata?.scope !== metadataScope || Date.now() - cachedMetadata.at >= 300000) agendaMetadata.current = {scope:metadataScope, at:Date.now(), rows:[clientRows, assetRows, ticketRows, userRows]};
      setClients(clientRows); setAssets(assetRows); setTickets(ticketRows);
      setAdmins(userRows.filter((entry) => ["admin", "tecnico"].includes(entry.role)));
    } catch (error) {
      const limited = isAgendaLimited(error);
      setLoadError(limited ? "Atualização da agenda aguardando liberação de requisições. Nova tentativa automática em 30 segundos." : (error.response?.data?.error || error.message || "Não foi possível carregar a agenda."));
      if (limited) {
        if (!agendaRetryTimer.current) agendaRetryTimer.current = window.setTimeout(() => {agendaRetryTimer.current=null; loadData({quiet:true});}, 30000);
      } else toast({ title: "Erro ao carregar agenda", description: error.message, variant: "destructive" });
    } finally {
      agendaLoadBusy.current = false;
      setLoading(false);
    }
  }, [demoFilter, isDemoMode, canEdit, user?.id, user?.role]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => { if (boardId) window.localStorage.setItem("sentix-agenda-board", boardId); }, [boardId]);
  useEffect(() => {
    let timer;
    const reload = () => { if(timer) return; timer = window.setTimeout(() => {timer=null; loadData({ quiet: true });}, 5000); };
    const unsubscribers = [base44.entities.AgendaBoard.subscribe(reload), base44.entities.AgendaColumn.subscribe(reload), base44.entities.AgendaCard.subscribe(reload)];
    return () => { window.clearTimeout(timer); window.clearTimeout(agendaRetryTimer.current); agendaRetryTimer.current=null; unsubscribers.forEach((unsubscribe) => unsubscribe?.()); };
  }, [loadData]);
  useEffect(() => {
    const pendingCardId = window.localStorage.getItem("sentix-agenda-open-card");
    if (!pendingCardId || !cards.length) return;
    const pendingCard = cards.find((card) => card.id === pendingCardId);
    if (!pendingCard) return;
    window.localStorage.removeItem("sentix-agenda-open-card");
    setBoardId(pendingCard.board_id);
    setModal({ card: pendingCard });
  }, [cards]);

  const boardColumns = useMemo(() => columns.filter((column) => column.board_id === boardId).sort((a, b) => (a.position || 0) - (b.position || 0)), [columns, boardId]);
  const activeCards = useMemo(() => cards.filter((card) => card.board_id === boardId && card.status !== "archived").sort((a, b) => (a.position || 0) - (b.position || 0)), [cards, boardId]);
  const archivedCards = useMemo(() => cards.filter((card) => card.board_id === boardId && card.status === "archived").sort((a, b) => new Date(b.updated_date || b.created_date || 0).getTime() - new Date(a.updated_date || a.created_date || 0).getTime()), [cards, boardId]);
  const visibleArchivedCards = useMemo(() => {
    const query = archiveSearch.trim().toLowerCase();
    return query ? archivedCards.filter((card) => [card.title, card.description].some((value) => String(value || "").toLowerCase().includes(query))) : archivedCards;
  }, [archiveSearch, archivedCards]);
  const filteredCards = useMemo(() => {
    if (view === "calendar" && !sourceFilters.sentix) return [];
    const query = search.trim().toLowerCase();
    return activeCards.filter((card) => {
      const clientName = relationName(clients, card.client_id, ["name", "company"]).toLowerCase();
      const matchesQuery = !query || [card.title, card.description, clientName, ...(card.labels || []).map((label) => label.name)].some((value) => String(value || "").toLowerCase().includes(query));
      return matchesQuery && (priorityFilter === "all" || card.priority === priorityFilter) && (clientFilter === "all" || card.client_id === clientFilter) && (assigneeFilter === "all" || (card.assigned_to || []).includes(assigneeFilter));
    });
  }, [activeCards, assigneeFilter, clientFilter, clients, priorityFilter, search, sourceFilters.sentix, view]);
  const sourceFiltering = view === "calendar" && Object.values(sourceFilters).some((enabled) => !enabled);
  const isFiltering = Boolean(search.trim() || priorityFilter !== "all" || clientFilter !== "all" || assigneeFilter !== "all" || sourceFiltering);
  const clearFilters = () => {
    setSearch("");
    setPriorityFilter("all");
    setClientFilter("all");
    setAssigneeFilter("all");
    setSourceFilters({ sentix: true, outlook: true, google: true, holidays: true });
  };

  const invoke = async (payload) => {
    const response = await base44.functions.invoke("agendaBoard", payload);
    if (response.data?.error) throw new Error(response.data.error);
    return response.data;
  };

  const syncCardToCalendar = async (card) => {
    if (!card.calendar_connection_id) return card;
    const connection = calendarConnections.find((item) => item.id === card.calendar_connection_id);
    if (!connection) throw new Error("A agenda selecionada não está mais conectada.");
    const start = card.start_at || card.due_at;
    const end = card.end_at || (start ? new Date(new Date(start).getTime() + 60 * 60 * 1000).toISOString() : "");
    if (!start || !end) {
      const message = "Defina início e término para sincronizar com a agenda externa.";
      await invoke({ action: "updateCard", card_id: card.id, card: { external_sync_status: "error", external_sync_error: message } });
      throw new Error(message);
    }
    try {
      await invoke({ action: "updateCard", card_id: card.id, card: { external_sync_status: "pending", external_sync_error: "" } });
      const eventId = card.external_event_id || (connection.provider === "outlook" ? card.outlook_event_id : "");
      const response = await base44.functions.invoke("calendarHub", {
        action: eventId ? "updateEvent" : "createEvent",
        connection_id: connection.id,
        event_id: eventId,
        event: { subject: card.title, body: card.description || "", start, end, location: card.location || "", reminder_minutes: card.reminder_minutes ?? 15 },
      });
      if (response.data?.error) throw new Error(response.data.error);
      const event = response.data.event;
      const syncedId = event?.raw_event_id || eventId;
      const updates = {
        calendar_provider: connection.provider,
        external_sync_status: "synced",
        external_event_id: syncedId,
        external_web_link: event?.web_link || card.external_web_link || "",
        external_last_sync_at: new Date().toISOString(),
        external_sync_error: "",
        outlook_sync_enabled: connection.provider === "outlook",
        ...(connection.provider === "outlook" ? { outlook_sync_status: "synced", outlook_event_id: syncedId, outlook_web_link: event?.web_link || card.outlook_web_link || "", outlook_last_sync_at: new Date().toISOString(), outlook_sync_error: "" } : {}),
      };
      const result = await invoke({ action: "updateCard", card_id: card.id, card: updates });
      await invoke({ action: "logOutlookSync", card_id: card.id, description: `Cartão “${card.title}” sincronizado com ${connection.provider === "google" ? "Google Agenda" : "Outlook"}.` });
      return result.card;
    } catch (error) {
      await invoke({ action: "updateCard", card_id: card.id, card: { external_sync_status: "error", external_sync_error: error.message } }).catch(() => {});
      throw error;
    }
  };

  const saveCard = async (form) => {
    const conflicts = holidaysForDate(holidays, form.start_at || form.due_at);
    if (conflicts.length > 0 && !window.confirm(`A data selecionada coincide com ${conflicts.map((holiday) => holiday.name).join(", ")}. Deseja salvar mesmo assim?`)) return;
    setSaving(true);
    try {
      const data = modal?.card
        ? await invoke({ action: "updateCard", card_id: modal.card.id, card: form })
        : await invoke({ action: "createCard", card: { ...form, is_demo: isDemoMode } });
      let saved = data.card;
      if (saved.calendar_connection_id) saved = await syncCardToCalendar(saved);
      if (saved.board_id && saved.board_id !== boardId) setBoardId(saved.board_id);
      setModal(null);
      await loadData({ quiet: true });
      toast({ title: modal?.card ? "Cartão atualizado" : "Cartão criado", description: saved.calendar_connection_id ? "Dados salvos e sincronizados com a agenda externa." : "Dados salvos na agenda administrativa." });
    } catch (error) {
      toast({ title: "Não foi possível salvar", description: error.message, variant: "destructive" });
      await loadData({ quiet: true });
    } finally {
      setSaving(false);
    }
  };

  const updateCardAttachments = async (card, attachments) => {
    const data = await invoke({ action: "updateCard", card_id: card.id, card: { attachments } });
    setCards((current) => current.map((item) => item.id === card.id ? data.card : item));
    setModal((current) => current?.card?.id === card.id ? { ...current, card: data.card } : current);
    return data.card;
  };

  const archiveCard = async (card) => {
    if (!window.confirm(`Arquivar o cartão “${card.title}”?`)) return;
    setSaving(true);
    try {
      const externalEventId = card.external_event_id || card.outlook_event_id;
      const connectionId = card.calendar_connection_id || calendarConnections.find((item) => item.provider === "outlook")?.id;
      if (externalEventId && connectionId && window.confirm("Remover também o compromisso correspondente da agenda externa?")) {
        const response = await base44.functions.invoke("calendarHub", { action: "deleteEvent", connection_id: connectionId, event_id: externalEventId });
        if (response.data?.error) throw new Error(response.data.error);
      }
      await invoke({ action: "updateCard", card_id: card.id, card: { status: "archived", calendar_connection_id: "", outlook_sync_enabled: false } });
      setModal(null);
      await loadData({ quiet: true });
      toast({ title: "Cartão arquivado", description: "Ele está disponível no botão Arquivados e pode ser restaurado." });
    } catch (error) {
      toast({ title: "Erro ao arquivar", description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const createTicketFromCard = async (card) => {
    setSaving(true);
    try {
      const response = await invoke({ action: "createTicketFromCard", card_id: card.id });
      const ticket = response.ticket;
      setModal(null);
      await loadData({ quiet: true });
      toast({ title: response.created ? "Chamado criado" : "Chamado já vinculado", description: `${ticket?.ticket_number || "Chamado"} vinculado ao cartão.` });
    } catch (error) {
      toast({ title: "Erro ao transformar em chamado", description: error.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const openTicket = (ticketId) => {
    if (!ticketId) return;
    const ticket = tickets.find((item) => item.id === ticketId);
    window.localStorage.setItem("sentix-open-ticket", ticketId);
    if (ticket?.client_id) {
      window.location.assign(window.location.pathname.startsWith("/m") ? `/m/clientes/${ticket.client_id}` : `/intranet/clientes/${ticket.client_id}`);
    } else {
      window.location.assign(window.location.pathname.startsWith("/m") ? "/m" : "/intranet");
    }
  };

  const createBoard = async () => {
    const name = newBoardName.trim();
    if (!name) return;
    setSaving(true);
    try {
      const data = await invoke({ action: "createBoard", name, is_demo: isDemoMode });
      setNewBoardName(""); setShowNewBoard(false); setBoardId(data.board.id);
      await loadData({ quiet: true });
      toast({ title: "Quadro criado" });
    } catch (error) {
      toast({ title: "Erro ao criar quadro", description: error.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const renameBoard = async () => {
    const current = boards.find((item) => item.id === boardId);
    if (!current) return;
    const name = window.prompt("Novo nome do quadro", current.name)?.trim();
    if (!name || name === current.name) return;
    try {
      await invoke({ action: "updateBoard", board_id: current.id, board: { name } });
      await loadData({ quiet: true });
      toast({ title: "Quadro renomeado" });
    } catch (error) { toast({ title: "Erro ao renomear quadro", description: error.message, variant: "destructive" }); }
  };

  const deleteBoard = async () => {
    const current = boards.find((item) => item.id === boardId);
    if (!current) return;
    const boardCards = cards.filter((card) => card.board_id === current.id);
    const syncedCount = boardCards.filter((card) => card.external_event_id || card.outlook_event_id).length;
    const warning = `Excluir permanentemente o quadro “${current.name}”, suas colunas e ${boardCards.length} cartão(ões)?${syncedCount ? `\n\n${syncedCount} compromisso(s) já sincronizado(s) continuarão existindo nas agendas externas.` : ""}`;
    if (!window.confirm(warning)) return;
    setSaving(true);
    try {
      await invoke({ action: "deleteBoard", board_id: current.id });
      setShowArchived(false);
      await loadData({ quiet: true });
      toast({ title: "Quadro excluído", description: "O quadro e seus dados internos foram removidos." });
    } catch (error) { toast({ title: "Não foi possível excluir o quadro", description: error.message, variant: "destructive" }); }
    finally { setSaving(false); }
  };

  const createColumn = async () => {
    const name = newColumnName.trim();
    if (!name || !boardId) return;
    setSaving(true);
    try {
      await invoke({ action: "createColumn", board_id: boardId, name });
      setNewColumnName(""); setShowNewColumn(false); await loadData({ quiet: true });
    } catch (error) {
      toast({ title: "Erro ao criar coluna", description: error.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const editColumn = async (column) => {
    const name = window.prompt("Nome da coluna", column.name)?.trim();
    if (!name || name === column.name) return;
    try { await invoke({ action: "updateColumn", column_id: column.id, column: { name } }); await loadData({ quiet: true }); }
    catch (error) { toast({ title: "Erro ao renomear coluna", description: error.message, variant: "destructive" }); }
  };

  const deleteColumn = async (column) => {
    const destination = boardColumns.find((item) => item.id !== column.id);
    if (!destination) {
      toast({ title: "Não é possível excluir", description: "Mantenha pelo menos uma coluna ativa no quadro.", variant: "destructive" });
      return;
    }
    const columnCards = cards.filter((card) => card.column_id === column.id);
    const message = columnCards.length
      ? `Excluir a coluna “${column.name}”? Os ${columnCards.length} cartão(ões), inclusive arquivados, serão movidos para “${destination.name}”.`
      : `Excluir a coluna vazia “${column.name}”?`;
    if (!window.confirm(message)) return;
    try {
      await invoke({ action: "deleteColumn", column_id: column.id, destination_column_id: destination.id });
      await loadData({ quiet: true });
      toast({ title: "Coluna excluída", description: columnCards.length ? `Cartões movidos para “${destination.name}”.` : "A coluna foi removida." });
    } catch (error) { toast({ title: "Erro ao excluir coluna", description: error.message, variant: "destructive" }); }
  };

  const restoreCard = async (card) => {
    const columnExists = boardColumns.some((column) => column.id === card.column_id);
    const target = columnExists ? card.column_id : boardColumns[0]?.id;
    if (!target) return;
    try {
      await invoke({ action: "updateCard", card_id: card.id, card: { status: "active", column_id: target } });
      await loadData({ quiet: true });
      toast({ title: "Cartão restaurado", description: "O cartão voltou para o quadro." });
    } catch (error) { toast({ title: "Erro ao restaurar cartão", description: error.message, variant: "destructive" }); }
  };

  const deleteArchivedCard = async (card) => {
    const externalWarning = card.external_event_id || card.outlook_event_id ? " O compromisso correspondente continuará existindo na agenda externa." : "";
    if (!window.confirm(`Excluir definitivamente o cartão “${card.title}”? Esta ação não pode ser desfeita.${externalWarning}`)) return;
    try {
      await invoke({ action: "deleteCard", card_id: card.id });
      await loadData({ quiet: true });
      toast({ title: "Cartão excluído definitivamente" });
    } catch (error) { toast({ title: "Erro ao excluir cartão", description: error.message, variant: "destructive" }); }
  };

  const handleDragEnd = async (result) => {
    if (!result.destination || isFiltering) return;
    if (result.type === "COLUMN") {
      if (result.source.index === result.destination.index) return;
      const before = columns;
      const reordered = [...boardColumns];
      const [moved] = reordered.splice(result.source.index, 1);
      reordered.splice(result.destination.index, 0, moved);
      const positioned = reordered.map((column, index) => ({ ...column, position: index }));
      setColumns((current) => [...current.filter((column) => column.board_id !== boardId), ...positioned]);
      try { await invoke({ action: "reorderColumns", updates: positioned.map(({ id, position }) => ({ id, position })) }); }
      catch (error) { setColumns(before); toast({ title: "Erro ao mover coluna", description: error.message, variant: "destructive" }); }
      return;
    }

    const sourceColumnId = result.source.droppableId.replace("column:", "");
    const destinationColumnId = result.destination.droppableId.replace("column:", "");
    const sourceCards = activeCards.filter((card) => card.column_id === sourceColumnId);
    const destinationCards = sourceColumnId === destinationColumnId ? sourceCards : activeCards.filter((card) => card.column_id === destinationColumnId);
    const movedCard = sourceCards[result.source.index];
    if (!movedCard) return;
    const nextSource = [...sourceCards];
    nextSource.splice(result.source.index, 1);
    const nextDestination = sourceColumnId === destinationColumnId ? nextSource : [...destinationCards];
    nextDestination.splice(result.destination.index, 0, { ...movedCard, column_id: destinationColumnId });
    const destinationColumn = boardColumns.find((column) => column.id === destinationColumnId);
    const nextStatus = destinationColumn?.is_done ? "completed" : "active";
    const affected = new Map();
    nextSource.forEach((card, position) => affected.set(card.id, { ...card, position }));
    nextDestination.forEach((card, position) => affected.set(card.id, { ...card, position, column_id: destinationColumnId, ...(card.id === movedCard.id ? { status: nextStatus } : {}) }));
    const previous = cards;
    setCards((current) => current.map((card) => affected.get(card.id) || card));
    try {
      await invoke({ action: "reorder", board_id: boardId, moved_card_id: movedCard.id, description: `Cartão “${movedCard.title}” movido para “${destinationColumn?.name || "outra coluna"}”.`, updates: [...affected.values()].map((card) => ({ id: card.id, column_id: card.column_id, position: card.position, ...(card.id === movedCard.id ? { status: nextStatus } : {}) })) });
    } catch (error) {
      setCards(previous);
      toast({ title: "Erro ao mover cartão", description: error.message, variant: "destructive" });
    }
  };

  const completeCard = async (card) => {
    const doneColumn = boardColumns.find((column) => column.is_done);
    try {
      await invoke({ action: "updateCard", card_id: card.id, card: { status: card.status === "completed" ? "active" : "completed", ...(doneColumn && card.status !== "completed" ? { column_id: doneColumn.id } : {}) } });
      await loadData({ quiet: true });
    } catch (error) { toast({ title: "Erro ao atualizar cartão", description: error.message, variant: "destructive" }); }
  };

  if (loading) return <div className="flex justify-center py-24"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;
  if (!boards.length && loadError) return <div role="status" className="rounded-lg border border-border p-5 space-y-3"><p>{loadError}</p><button onClick={() => loadData()} className="rounded-md bg-primary px-4 py-2 text-white">Tentar novamente</button></div>;

  const board = boards.find((item) => item.id === boardId);
  const rangeStart = startOfWeek(startOfMonth(calendarMonth), { weekStartsOn: 0 });
  const rangeEnd = endOfWeek(endOfMonth(calendarMonth), { weekStartsOn: 0 });
  const calendarDays = eachDayOfInterval({ start: rangeStart, end: rangeEnd });
  const selectedCards = filteredCards.filter((card) => card.start_at && isSameDay(new Date(card.start_at), selectedDay) || !card.start_at && card.due_at && isSameDay(new Date(card.due_at), selectedDay));
  const linkedExternalKeys = new Set((sourceFilters.sentix ? activeCards : []).map((card) => card.external_event_id && card.calendar_connection_id ? `${card.calendar_connection_id}:${card.external_event_id}` : "").filter(Boolean));
  const linkedLegacyOutlookIds = new Set((sourceFilters.sentix ? activeCards : []).map((card) => card.outlook_event_id).filter(Boolean));
  const visibleExternalEvents = externalEvents.filter((event) => sourceFilters[event.provider] !== false && !linkedExternalKeys.has(`${event.connection_id}:${event.raw_event_id}`) && !(event.provider === "outlook" && linkedLegacyOutlookIds.has(event.raw_event_id)));
  const selectedExternalEvents = visibleExternalEvents.filter((event) => event.start && isSameDay(new Date(event.start), selectedDay));
  const visibleHolidays = sourceFilters.holidays ? holidays : [];
  const selectedHolidays = visibleHolidays.filter((holiday) => holidaysForDate([holiday], selectedDay).length > 0);
  const scheduledTicketItems = (sourceFilters.sentix ? tickets : []).filter((ticket) => ticket.scheduled_date && ["open", "in_progress", "reopened"].includes(ticket.status));
  const selectedScheduledTickets = scheduledTicketItems.filter((ticket) => isSameDay(new Date(ticket.scheduled_date), selectedDay));

  return (
    <div className="space-y-4">
      {loadError && <p role="status" className="rounded-md border border-border p-3 text-sm text-foreground/60">{loadError}</p>}
      <div className="rounded-xl border border-border bg-card p-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <select value={boardId} onChange={(event) => setBoardId(event.target.value)} className="min-w-[210px] rounded-md border border-input bg-background px-3 py-2 text-sm font-semibold text-foreground outline-none focus:border-primary">
              {boards.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            {canEdit && <button type="button" onClick={() => setShowNewBoard((current) => !current)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-foreground/65 hover:border-primary hover:text-primary"><Plus className="h-4 w-4" />Quadro</button>}
            {canEdit && <button type="button" onClick={renameBoard} disabled={!board} className="rounded-md border border-border p-2 text-foreground/50 hover:border-primary hover:text-primary disabled:opacity-40" title="Renomear quadro"><MoreHorizontal className="h-4 w-4" /></button>}
            {canEdit && <button type="button" onClick={deleteBoard} disabled={!board || boards.length <= 1 || saving} className="rounded-md border border-border p-2 text-foreground/40 hover:border-destructive/40 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-30" title={boards.length <= 1 ? "Mantenha pelo menos um quadro" : "Excluir quadro"}><Trash2 className="h-4 w-4" /></button>}
            {canEdit && showNewBoard && <div className="flex gap-1"><input value={newBoardName} onChange={(event) => setNewBoardName(event.target.value)} onKeyDown={(event) => event.key === "Enter" && createBoard()} placeholder="Nome do novo quadro" className="w-48 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" /><button type="button" onClick={createBoard} disabled={saving} className="rounded-md bg-primary px-3 text-white"><Check className="h-4 w-4" /></button></div>}
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[210px] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/35" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar cartões..." className="w-full rounded-md border border-input bg-background py-2 pl-9 pr-3 text-sm outline-none focus:border-primary" /></div>
            <select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)} className="rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="all">Prioridades</option>{Object.keys(PRIORITY).map((item) => <option key={item}>{item}</option>)}</select>
            <select value={clientFilter} onChange={(event) => setClientFilter(event.target.value)} className="max-w-[190px] rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="all">Todos os clientes</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name || client.company}</option>)}</select>
            <select value={assigneeFilter} onChange={(event) => setAssigneeFilter(event.target.value)} className="max-w-[190px] rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="all">Todos os técnicos</option>{admins.map((admin) => <option key={admin.id || admin.email} value={admin.email}>{admin.full_name || admin.display_name || admin.email}</option>)}</select>
            {isFiltering && <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground/55 hover:border-primary hover:text-primary"><X className="h-4 w-4" />Limpar</button>}
            <button type="button" onClick={() => setShowArchived(true)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground/55 hover:border-primary hover:text-primary"><Archive className="h-4 w-4" />Arquivados <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px]">{archivedCards.length}</span></button>
            {canEdit && <button type="button" onClick={() => setModal({ card: null })} disabled={!boardColumns.length} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-50"><Plus className="h-4 w-4" />Novo cartão</button>}
          </div>
        </div>
        {view === "calendar" && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3"><span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-foreground/40">Exibir</span>{[
          { id: "sentix", label: "Sentix", color: "#f04b36" },
          { id: "outlook", label: "Outlook", color: "#2563eb" },
          { id: "google", label: "Google", color: "#16a34a" },
          { id: "holidays", label: "Feriados", color: "#d97706" },
        ].map((source) => <button key={source.id} type="button" onClick={() => setSourceFilters((current) => ({ ...current, [source.id]: !current[source.id] }))} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${sourceFilters[source.id] ? "border-foreground/15 bg-secondary/50 text-foreground/75" : "border-border bg-background text-foreground/30 line-through"}`} aria-pressed={sourceFilters[source.id]}><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: sourceFilters[source.id] ? source.color : "#94a3b8" }} />{source.label}</button>)}</div>}
        {isFiltering && <div className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-600"><Filter className="h-3.5 w-3.5" />Arrastar cartões fica desativado enquanto houver filtros ativos.</div>}
      </div>

      {view === "board" && (
        <DragDropContext onDragEnd={handleDragEnd}>
          <Droppable droppableId={`board:${boardId}`} direction="horizontal" type="COLUMN">
            {(provided) => (
              <div ref={provided.innerRef} {...provided.droppableProps} className="flex min-h-[560px] gap-4 overflow-x-auto pb-4">
                {boardColumns.map((column, columnIndex) => {
                  const columnCards = filteredCards.filter((card) => card.column_id === column.id);
                  return (
                    <Draggable key={column.id} draggableId={`agenda-column:${column.id}`} index={columnIndex} isDragDisabled={isFiltering || !canEdit}>
                      {(columnProvided, columnSnapshot) => (
                        <section ref={columnProvided.innerRef} {...columnProvided.draggableProps} className={`w-[300px] shrink-0 rounded-xl border border-border bg-secondary/30 ${columnSnapshot.isDragging ? "shadow-xl ring-2 ring-primary/30" : ""}`}>
                          <div className="flex items-center gap-2 border-b border-border px-3 py-3" style={{ borderTop: `3px solid ${column.color || "#64748b"}` }}>
                            <button type="button" {...columnProvided.dragHandleProps} disabled={isFiltering} className="cursor-grab text-foreground/30"><GripVertical className="h-4 w-4" /></button>
                            <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-foreground">{column.name}</h3>
                            <span className="rounded-full bg-background px-2 py-0.5 text-[10px] font-bold text-foreground/50">{columnCards.length}</span>
                            {canEdit && <button type="button" onClick={() => editColumn(column)} className="rounded p-1 text-foreground/35 hover:bg-background hover:text-primary" title="Renomear coluna"><MoreHorizontal className="h-4 w-4" /></button>}
                            {canEdit && <button type="button" onClick={() => deleteColumn(column)} disabled={boardColumns.length <= 1} className="rounded p-1 text-foreground/25 hover:bg-destructive/5 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-25" title={boardColumns.length <= 1 ? "Mantenha pelo menos uma coluna" : "Excluir coluna"}><Trash2 className="h-3.5 w-3.5" /></button>}
                          </div>
                          <Droppable droppableId={`column:${column.id}`} type="CARD">
                            {(cardProvided, cardSnapshot) => (
                              <div ref={cardProvided.innerRef} {...cardProvided.droppableProps} className={`min-h-[470px] space-y-2 p-2 ${cardSnapshot.isDraggingOver ? "bg-primary/5" : ""}`}>
                                {columnCards.map((card, cardIndex) => <Draggable key={card.id} draggableId={`agenda-card:${card.id}`} index={cardIndex} isDragDisabled={isFiltering || !canEdit}>{(cardDragProvided, cardDragSnapshot) => <div ref={cardDragProvided.innerRef} {...cardDragProvided.draggableProps} className={cardDragSnapshot.isDragging ? "rotate-1" : ""} style={cardDragProvided.draggableProps.style}><CardPreview card={card} clients={clients} assets={assets} onOpen={(item) => setModal({ card: item })} dragHandleProps={cardDragProvided.dragHandleProps} /></div>}</Draggable>)}
                                {cardProvided.placeholder}
                                {canEdit && <button type="button" onClick={() => setModal({ card: null, columnId: column.id })} className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border py-2 text-xs text-foreground/45 hover:border-primary/40 hover:text-primary"><Plus className="h-3.5 w-3.5" />Adicionar cartão</button>}
                              </div>
                            )}
                          </Droppable>
                        </section>
                      )}
                    </Draggable>
                  );
                })}
                {provided.placeholder}
                {canEdit && <div className="w-[280px] shrink-0">{showNewColumn ? <div className="rounded-xl border border-border bg-card p-3"><input autoFocus value={newColumnName} onChange={(event) => setNewColumnName(event.target.value)} onKeyDown={(event) => event.key === "Enter" && createColumn()} placeholder="Nome da coluna" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" /><div className="mt-2 flex gap-2"><button type="button" onClick={createColumn} className="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white">Adicionar</button><button type="button" onClick={() => setShowNewColumn(false)} className="rounded-md px-3 py-1.5 text-xs text-foreground/55">Cancelar</button></div></div> : <button type="button" onClick={() => setShowNewColumn(true)} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/60 py-3 text-sm text-foreground/55 hover:border-primary hover:text-primary"><Plus className="h-4 w-4" />Adicionar coluna</button>}</div>}
              </div>
            )}
          </Droppable>
        </DragDropContext>
      )}

      {view === "list" && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left"><thead className="border-b border-border bg-secondary/30 text-[11px] uppercase tracking-wide text-foreground/45"><tr><th className="px-4 py-3">Cartão</th><th className="px-4 py-3">Coluna</th><th className="px-4 py-3">Empresa</th><th className="px-4 py-3">Responsável</th><th className="px-4 py-3">Prioridade</th><th className="px-4 py-3">Prazo</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-border">{filteredCards.map((card) => { const column = boardColumns.find((item) => item.id === card.column_id); return <tr key={card.id} onClick={() => setModal({ card })} className="cursor-pointer text-sm hover:bg-secondary/20"><td className="max-w-[320px] px-4 py-3"><div className="truncate font-semibold text-foreground">{card.title}</div><div className="mt-0.5 truncate text-xs text-foreground/40">{card.description || "Sem descrição"}</div></td><td className="px-4 py-3"><span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: column?.color }} />{column?.name || "—"}</span></td><td className="px-4 py-3">{relationName(clients, card.client_id, ["name", "company"]) || "—"}</td><td className="px-4 py-3">{card.assigned_to?.[0] || "—"}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${PRIORITY[card.priority] || PRIORITY.Média}`}>{card.priority || "Média"}</span></td><td className={`px-4 py-3 ${dueState(card) === "overdue" ? "font-semibold text-red-600" : ""}`}>{card.due_at ? format(new Date(card.due_at), "dd/MM/yyyy HH:mm") : "—"}</td><td className="px-4 py-3"><button type="button" onClick={(event) => { event.stopPropagation(); completeCard(card); }} className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${card.status === "completed" ? "bg-emerald-500/10 text-emerald-600" : "bg-secondary text-foreground/55"}`}>{card.status === "completed" ? <CheckCircle2 className="h-3 w-3" /> : <Circle className="h-3 w-3" />}{card.status === "completed" ? "Concluído" : "Ativo"}</button></td></tr>; })}</tbody></table></div>
          {filteredCards.length === 0 && <div className="py-16 text-center text-sm text-foreground/45">Nenhum cartão encontrado.</div>}
        </div>
      )}

      {view === "calendar" && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border p-4"><button type="button" onClick={() => setCalendarMonth(subMonths(calendarMonth, 1))} className="rounded-md p-2 hover:bg-secondary"><ChevronLeft className="h-5 w-5" /></button><button type="button" onClick={() => { setCalendarMonth(new Date()); setSelectedDay(new Date()); }} className="font-heading text-lg font-bold capitalize text-foreground">{format(calendarMonth, "MMMM 'de' yyyy", { locale: ptBR })}</button><button type="button" onClick={() => setCalendarMonth(addMonths(calendarMonth, 1))} className="rounded-md p-2 hover:bg-secondary"><ChevronRight className="h-5 w-5" /></button></div>
            <div className="flex flex-wrap items-center gap-4 border-b border-border bg-secondary/10 px-4 py-2 text-[11px] text-foreground/50">
              {sourceFilters.sentix && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-primary" />Agenda Sentix</span>}
              {sourceFilters.sentix && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-orange-600" />Chamados agendados</span>}
              {calendarConnections.filter((connection) => sourceFilters[connection.provider] !== false).map((connection) => <span key={connection.id} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: connection.color || (connection.provider === "google" ? "#16a34a" : "#2563eb") }} />{connection.connection_label || connection.account_name || connection.account_email}</span>)}
              {sourceFilters.holidays && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" />Feriados</span>}
              {externalLoading && <span className="ml-auto inline-flex items-center gap-1.5 text-blue-600"><Loader2 className="h-3.5 w-3.5 animate-spin" />Sincronizando...</span>}
            </div>
            <div className="grid grid-cols-7 border-b border-border bg-secondary/20">{WEEK_DAYS.map((day) => <div key={day} className="py-2 text-center text-[11px] font-semibold text-foreground/45">{day}</div>)}</div>
            <div className="grid grid-cols-7">
              {calendarDays.map((day) => {
                const dayCards = filteredCards.filter((card) => card.start_at && isSameDay(new Date(card.start_at), day) || !card.start_at && card.due_at && isSameDay(new Date(card.due_at), day));
                const dayExternalEvents = visibleExternalEvents.filter((event) => event.start && isSameDay(new Date(event.start), day));
                const dayHolidays = visibleHolidays.filter((holiday) => holidaysForDate([holiday], day).length > 0);
                const dayScheduledTickets = scheduledTicketItems.filter((ticket) => isSameDay(new Date(ticket.scheduled_date), day));
                const visibleItems = [
                  ...dayCards.map((card) => ({ kind: "card", item: card, time: card.start_at || card.due_at })),
                  ...dayScheduledTickets.map((ticket) => ({ kind: "ticket", item: ticket, time: ticket.scheduled_date })),
                  ...dayExternalEvents.map((event) => ({ kind: "external", item: event, time: event.start })),
                  ...dayHolidays.map((holiday) => ({ kind: "holiday", item: holiday, time: `${holiday.date}T00:00:00` })),
                ].sort((a, b) => new Date(a.time || 0).getTime() - new Date(b.time || 0).getTime());
                return (
                  <button type="button" key={day.toISOString()} onClick={() => setSelectedDay(day)} onDoubleClick={() => canEdit && setModal({ card: null, day })} className={`min-h-[112px] border-b border-r border-border p-1.5 text-left hover:bg-secondary/25 ${isSameDay(day, selectedDay) ? "bg-primary/5 ring-1 ring-inset ring-primary/25" : ""}`}>
                    <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${isSameDay(day, new Date()) ? "bg-primary text-white" : isSameMonth(day, calendarMonth) ? "text-foreground" : "text-foreground/25"}`}>{format(day, "d")}</span>
                    <div className="mt-1 space-y-1">
                      {visibleItems.slice(0, 3).map(({ kind, item, time }) => (
                        <div key={`${kind}:${item.id}`} className="truncate rounded px-1.5 py-0.5 text-[10px] font-semibold text-white" style={{ background: kind === "card" ? boardColumns.find((column) => column.id === item.column_id)?.color || "#2563eb" : kind === "holiday" ? item.color || "#d97706" : kind === "ticket" ? "#ea580c" : item.source_color || "#2563eb" }}>
                          {kind === "holiday" ? "Feriado" : time ? format(new Date(time), "HH:mm") : "Prazo"} {kind === "external" ? "↻ " : kind === "ticket" ? "⚑ " : kind === "holiday" ? "◆ " : ""}{item.title || item.subject || item.name}
                        </div>
                      ))}
                      {visibleItems.length > 3 && <div className="px-1 text-[10px] text-foreground/40">+{visibleItems.length - 3} item(ns)</div>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <aside className="rounded-xl border border-border bg-card p-4">
            <div className="mb-4 flex items-center justify-between">
              <div><div className="text-xs text-foreground/40">Agenda de</div><h3 className="font-heading font-bold capitalize text-foreground">{format(selectedDay, "dd 'de' MMMM", { locale: ptBR })}</h3></div>
              {canEdit && <button type="button" onClick={() => setModal({ card: null, day: selectedDay })} className="rounded-md p-2 text-primary hover:bg-primary/10" title="Novo cartão Sentix"><Plus className="h-5 w-5" /></button>}
            </div>
            {selectedCards.length === 0 && selectedExternalEvents.length === 0 && selectedHolidays.length === 0 && selectedScheduledTickets.length === 0 ? (
              <div className="py-12 text-center"><CalendarDays className="mx-auto mb-2 h-8 w-8 text-foreground/20" /><p className="text-sm text-foreground/40">Nenhuma atividade nesta data.</p></div>
            ) : (
              <div className="space-y-2">
                {selectedCards.map((card) => <button type="button" key={card.id} onClick={() => setModal({ card })} className="w-full rounded-lg border border-border p-3 text-left hover:border-primary/40"><div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold text-foreground">{card.title}</span><span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${PRIORITY[card.priority] || PRIORITY.Média}`}>{card.priority}</span></div>{card.start_at && <div className="mt-1 flex items-center gap-1 text-xs text-primary"><Clock3 className="h-3 w-3" />{format(new Date(card.start_at), "HH:mm")}{card.end_at ? ` – ${format(new Date(card.end_at), "HH:mm")}` : ""}</div>}{card.location && <div className="mt-1 flex items-center gap-1 text-xs text-foreground/40"><MapPin className="h-3 w-3" />{card.location}</div>}</button>)}
                {selectedScheduledTickets.map((ticket) => <button type="button" key={ticket.id} onClick={() => openTicket(ticket.id)} className="w-full rounded-lg border border-orange-500/30 bg-orange-500/5 p-3 text-left hover:border-orange-500/60"><div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold text-foreground">{ticket.subject}</span><span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${PRIORITY[ticket.priority] || PRIORITY.Média}`}>{ticket.priority}</span></div><div className="mt-1 flex items-center gap-1 text-xs text-orange-600"><LifeBuoy className="h-3 w-3" />{ticket.ticket_number || "Chamado"} · {format(new Date(ticket.scheduled_date), "HH:mm")}</div></button>)}
                {selectedExternalEvents.map((event) => <button type="button" key={event.id} onClick={() => onExternalEventOpen?.(event)} className="w-full rounded-lg border bg-card p-3 text-left hover:shadow-sm" style={{ borderColor: `${event.source_color || "#2563eb"}66` }}><div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold text-foreground">{event.subject}</span><span className="rounded-full px-2 py-0.5 text-[9px] font-bold text-white" style={{ backgroundColor: event.source_color || "#2563eb" }}>{event.source_name || (event.provider === "google" ? "Google" : "Outlook")}</span></div><div className="mt-1 flex items-center gap-1 text-xs" style={{ color: event.source_color || "#2563eb" }}><Clock3 className="h-3 w-3" />{format(new Date(event.start), "HH:mm")}{event.end ? ` – ${format(new Date(event.end), "HH:mm")}` : ""}</div>{event.location && <div className="mt-1 flex items-center gap-1 text-xs text-foreground/40"><MapPin className="h-3 w-3" />{event.location}</div>}</button>)}
                {selectedHolidays.map((holiday) => <div key={holiday.id} className="w-full rounded-lg border border-amber-500/30 bg-amber-500/5 p-3"><div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-bold text-foreground">{holiday.name}</span><span className="rounded-full bg-amber-600 px-2 py-0.5 text-[9px] font-bold text-white">Feriado</span></div><div className="mt-1 flex items-center gap-1 text-xs text-amber-700"><Flag className="h-3 w-3" />{holidayScopeLabel(holiday)}</div></div>)}
              </div>
            )}
          </aside>
        </div>
      )}

      {showArchived && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 px-4 backdrop-blur-sm" onClick={() => setShowArchived(false)}>
          <div className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div><h2 className="font-heading text-lg font-bold text-foreground">Cartões arquivados</h2><p className="mt-0.5 text-xs text-foreground/45">Restaure um cartão ou exclua-o definitivamente.</p></div>
              <button type="button" onClick={() => setShowArchived(false)} className="rounded-md p-2 text-foreground/45 hover:bg-secondary"><X className="h-5 w-5" /></button>
            </div>
            <div className="border-b border-border p-4">
              <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/35" /><input value={archiveSearch} onChange={(event) => setArchiveSearch(event.target.value)} placeholder="Buscar nos cartões arquivados..." className="w-full rounded-md border border-input bg-background py-2 pl-9 pr-10 text-sm outline-none focus:border-primary" />{archiveSearch && <button type="button" onClick={() => setArchiveSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-foreground/35 hover:text-primary"><X className="h-4 w-4" /></button>}</div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {visibleArchivedCards.length === 0 ? (
                <div className="py-16 text-center"><Archive className="mx-auto mb-3 h-9 w-9 text-foreground/20" /><p className="text-sm text-foreground/45">{archiveSearch ? "Nenhum cartão arquivado encontrado." : "Nenhum cartão arquivado neste quadro."}</p></div>
              ) : (
                <div className="space-y-2">
                  {visibleArchivedCards.map((card) => {
                    const column = boardColumns.find((item) => item.id === card.column_id);
                    return (
                      <div key={card.id} className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold text-foreground">{card.title}</div><div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-foreground/45"><span>{column?.name || "Coluna removida"}</span>{card.updated_date && <span>Arquivado em {format(new Date(card.updated_date), "dd/MM/yyyy HH:mm")}</span>}{(card.external_event_id || card.outlook_event_id) && <span className="text-blue-600">Vinculado à agenda externa</span>}</div></div>
                        <div className="flex shrink-0 gap-2"><button type="button" onClick={() => restoreCard(card)} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-semibold text-primary hover:border-primary"><RefreshCw className="h-3.5 w-3.5" />Restaurar</button><button type="button" onClick={() => deleteArchivedCard(card)} className="inline-flex items-center gap-1.5 rounded-md border border-destructive/25 px-3 py-2 text-xs font-semibold text-destructive hover:bg-destructive/5"><Trash2 className="h-3.5 w-3.5" />Excluir</button></div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {modal && <CardModal key={modal.card?.id || `new-${modal.columnId || ""}-${modal.day || ""}`} card={modal.card} boardId={boardId} defaultColumnId={modal.columnId} defaultDay={modal.day} boards={boards} columns={columns} clients={clients} assets={assets} tickets={tickets} admins={admins} calendarConnections={calendarConnections} holidays={holidays} saving={saving} onSave={saveCard} onAttachmentsChange={updateCardAttachments} onArchive={archiveCard} onCreateTicket={createTicketFromCard} onOpenTicket={openTicket} onClose={() => !saving && setModal(null)} />}
      {!board && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-700"><AlertTriangle className="mr-2 inline h-4 w-4" />Nenhum quadro disponível.</div>}
    </div>
  );
}