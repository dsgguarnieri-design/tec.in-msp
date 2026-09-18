import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { X, Send, Loader2, Lock, RotateCcw, Paperclip, Video, FileText, Trash2, MapPin, Monitor, Wrench, Timer as TimerIcon, AlertCircle, StickyNote, MessageSquareText, Columns3, CalendarClock } from "lucide-react";
import TicketRatingModal from "@/components/tecin/TicketRatingModal";
import TicketHistoryPanel from "@/components/tecin/TicketHistoryPanel";
import TicketChecklist from "@/components/tecin/TicketChecklist";
import { formatDateTime } from "@/utils/formatDate";
import { isTicketScheduled } from "@/utils/ticketSla";
import RemoteAccessButton from "@/components/tecin/RemoteAccessButton";
import { RESPONSE_TEMPLATES } from "@/components/tecin/TicketResponseTemplates";
import { useDialogAccessibility } from "@/hooks/useDialogAccessibility";

const STATUS_CONFIG = {
  open: { label: "Aberto", className: "bg-primary/10 text-primary" },
  in_progress: { label: "Em Andamento", className: "bg-blue-100 text-blue-700" },
  service_completed: { label: "Serviço Concluído", className: "bg-teal-100 text-teal-700" },
  reopened: { label: "Reaberto", className: "bg-amber-100 text-amber-700" },
  resolved: { label: "Resolvido", className: "bg-green-100 text-green-700" },
  closed: { label: "Fechado", className: "bg-slate-100 text-slate-500" },
};

const SERVICE_TYPE_CONFIG = {
  local: { label: "Atendimento Local", className: "bg-orange-100 text-orange-700", icon: MapPin },
  remoto: { label: "Atendimento Remoto", className: "bg-purple-100 text-purple-700", icon: Monitor },
};

function formatDuration(ms) {
  if (!ms || ms < 0) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}`;
}

function formatBillable(ms) {
  if (!ms || ms <= 0) return "0h";
  const hours = ms / 3600000;
  const h = Math.floor(hours);
  const half = (hours - h) >= 0.5;
  return half ? `${h + 0.5}h` : `${h}h`;
}

const fmtDateTime = (d) => formatDateTime(d);

const isoToLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function TicketConversation({ ticket, client, onClose }) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isStaff = isAdmin || user?.role === "gestor";
  const canChangeInProgress = user?.role === "admin";
  const [updatingServiceType, setUpdatingServiceType] = useState(false);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState("");
  const [sending, setSending] = useState(false);
  const [currentTicket, setCurrentTicket] = useState(ticket);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [messageAttachments, setMessageAttachments] = useState([]);
  const [uploadingMsgFiles, setUploadingMsgFiles] = useState(false);
  const [linkedAsset, setLinkedAsset] = useState(null);
  const [isInternalMode, setIsInternalMode] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [deletingMsgId, setDeletingMsgId] = useState(null);
  const [agendaCardLoading, setAgendaCardLoading] = useState(false);
  const [technicians, setTechnicians] = useState([]);
  const [assigningTech, setAssigningTech] = useState(false);
  const [scheduledDateInput, setScheduledDateInput] = useState("");
  const [savingSchedule, setSavingSchedule] = useState(false);
  const messagesEndRef = useRef(null);
  const msgFileInputRef = useRef(null);
  const dialogRef = useDialogAccessibility(true, onClose);

  const isImage = (type) => type?.startsWith("image/");
  const isVideo = (type) => type?.startsWith("video/");

  const loadMessages = async () => {
    try {
      const msgs = await base44.entities.TicketMessage.filter(
        { ticket_id: ticket.id },
        "created_date",
        200
      );
      setMessages(msgs);
      const field = user?.role === "admin" ? "unread_count_admin" : (user?.role === "gestor" || user?.role === "tecnico") ? "unread_count_gestor" : "unread_count_client";
      if ((currentTicket[field] || 0) > 0) {
        base44.entities.SupportTicket.update(ticket.id, { [field]: 0 }).catch(() => {});
        setCurrentTicket((prev) => ({ ...prev, [field]: 0 }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMessages();
  }, [ticket.id]);

  useEffect(() => {
    const unsubscribe = base44.entities.TicketMessage.subscribe((event) => {
      if (event.data?.ticket_id === ticket.id) {
        loadMessages();
      }
    });
    return unsubscribe;
  }, [ticket.id]);

  useEffect(() => {
    const unsubscribe = base44.entities.SupportTicket.subscribe((event) => {
      if (event.data?.id === ticket.id) {
        setCurrentTicket((prev) => ({ ...prev, ...event.data }));
      }
    });
    return unsubscribe;
  }, [ticket.id]);

  useEffect(() => {
    if (!ticket.asset_id) { setLinkedAsset(null); return; }
    base44.entities.Asset.get(ticket.asset_id)
      .then(setLinkedAsset)
      .catch(() => setLinkedAsset(null));
  }, [ticket.asset_id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    base44.functions.invoke("listUsers", {})
      .then((res) => {
        const allUsers = res.data?.users || [];
        const staff = allUsers.filter((u) => ["admin", "tecnico"].includes(u.role));
        setTechnicians(staff);
      })
      .catch(() => setTechnicians([]));
  }, [isAdmin]);

  const handleAssignTechnician = async (techEmail) => {
    setAssigningTech(true);
    try {
      const res = await base44.functions.invoke("updateTicketStatus", {
        ticketId: ticket.id,
        assigned_technician: techEmail || null,
      });
      if (res.data?.error) throw new Error(res.data.error);
      setCurrentTicket((prev) => ({ ...prev, assigned_technician: techEmail || null }));
      toast({ title: "Técnico atribuído", description: techEmail ? "Técnico designado para o chamado." : "Técnico removido do chamado." });
    } catch (err) {
      toast({ title: "Erro ao atribuir técnico", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setAssigningTech(false);
    }
  };

  const isLocked = currentTicket.status === "resolved" || currentTicket.status === "closed";
  const isServiceCompleted = currentTicket.status === "service_completed";

  const visibleMessages = isStaff ? messages : messages.filter((m) => !m.is_internal);

  const handleSend = async (e) => {
    e.preventDefault();
    if ((!content.trim() && messageAttachments.length === 0) || isLocked) return;
    setSending(true);
    try {
      const sharedWith = [
        ...(ticket.shared_with || []),
        ...(currentTicket.shared_with || []),
        currentTicket.opened_by_email || ticket.opened_by_email,
      ].filter((v, i, arr) => v && arr.indexOf(v) === i);

      const response = await base44.functions.invoke("sendTicketMessage", {
        ticketId: ticket.id,
        content: content.trim(),
        author_name: user?.full_name || user?.email || "Usuário",
        author_email: user?.email,
        author_role: isStaff ? "admin" : "client",
        is_internal: isInternalMode,
        attachments: messageAttachments,
        shared_with: isInternalMode ? [] : sharedWith,
      });
      if (!response.data?.success) {
        throw new Error(response.data?.error || "Não foi possível enviar a mensagem.");
      }
      const msg = response.data?.message;
      if (!msg) {
        throw new Error("A mensagem não foi confirmada pelo servidor.");
      }
      const serverTicketUpdates = response.data?.ticket_updates || {};
      setCurrentTicket((prev) => ({ ...prev, ...serverTicketUpdates }));
      // Skip email notification for internal notes
      if (!isInternalMode && Object.keys(serverTicketUpdates).length === 0) {
        // Determine which counters to increment
        const updates = {};
        if (isStaff || user?.role === "tecnico") {
          // Staff sends → client has unread
          updates.unread_count_client = (currentTicket.unread_count_client || 0) + 1;
          if (user?.role === "admin") {
            // Admin sends → gestor has unread
            updates.unread_count_gestor = (currentTicket.unread_count_gestor || 0) + 1;
          } else {
            // Gestor/técnico sends → admin has unread
            updates.unread_count_admin = (currentTicket.unread_count_admin || 0) + 1;
          }
        } else {
          // Client sends → admin AND gestor have unread
          updates.unread_count_admin = (currentTicket.unread_count_admin || 0) + 1;
          updates.unread_count_gestor = (currentTicket.unread_count_gestor || 0) + 1;
        }
        setCurrentTicket((prev) => ({ ...prev, ...updates }));
        try {
          // Direct update works for admin/gestor and ticket creators (RLS permits)
          await base44.entities.SupportTicket.update(ticket.id, updates);
        } catch (e) {
          // RLS blocked direct update, fall back to backend function with service role
          for (const field of Object.keys(updates)) {
            try {
              await base44.functions.invoke("sendTicketEmail", {
                event: "message_added",
                ticket_data: {
                  ticket_id: ticket.id,
                  ticket_number: ticket.ticket_number || "",
                  subject: ticket.subject,
                  status: currentTicket.status,
                },
                author_name: msg.author_name,
                content: msg.content,
                counter_field: field,
              });
            } catch (e2) {
              // Non-blocking
            }
          }
        }
      }
      setContent("");
      setMessageAttachments([]);
      setIsInternalMode(false);
      loadMessages();
    } catch (err) {
      console.error(err);
      toast({
        title: "Não foi possível enviar a mensagem",
        description: err.message || "Verifique sua conexão e tente novamente.",
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  const handleFiles = async (files) => {
    if (files.length === 0) return;
    // Arquivos arrastados direto do WhatsApp chegam com 0 bytes e são rejeitados pelo upload
    const valid = files.filter((f) => f.size > 0);
    const empty = files.filter((f) => f.size <= 0);
    if (empty.length > 0) {
      toast({
        title: "Arquivo vazio ignorado",
        description: `${empty.map((f) => f.name).join(", ")} — salve o arquivo no computador antes de anexar (arrastar direto do WhatsApp não funciona).`,
        variant: "destructive",
      });
    }
    if (valid.length === 0) return;
    setUploadingMsgFiles(true);
    try {
      const uploaded = [];
      for (const file of valid) {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        uploaded.push({ file_url, file_name: file.name, file_type: file.type });
      }
      setMessageAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      console.error(err);
      toast({ title: "Erro ao enviar arquivo", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setUploadingMsgFiles(false);
    }
  };

  const handleMsgFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    await handleFiles(files);
    if (msgFileInputRef.current) msgFileInputRef.current.value = "";
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(Array.from(e.dataTransfer.files || []));
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types?.includes("Files")) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleRemoveMsgAttachment = (index) => {
    setMessageAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDeleteMessage = async (msgId) => {
    setDeletingMsgId(msgId);
    try {
      await base44.entities.TicketMessage.delete(msgId);
      toast({ title: "Mensagem excluída", description: "A mensagem foi removida com sucesso." });
      loadMessages();
    } catch (err) {
      toast({ title: "Erro ao excluir mensagem", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setDeletingMsgId(null);
    }
  };

  const handleReopen = async () => {
    setUpdatingStatus(true);
    try {
      const res = await base44.functions.invoke("updateTicketStatus", {
        ticketId: ticket.id,
        status: "reopened",
      });
      if (res.data?.error) throw new Error(res.data.error);
      setCurrentTicket({ ...currentTicket, status: "reopened" });
      toast({ title: "Chamado reaberto", description: "O status foi alterado para Reaberto." });
    } catch (err) {
      toast({ title: "Erro ao reabrir chamado", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const requestStatusChange = (newStatus) => {
    if (newStatus === "resolved" || newStatus === "closed") {
      setPendingStatus(newStatus);
    } else {
      handleStatusChange(newStatus);
    }
  };

  const handleRatingConfirm = async (rating = null) => {
    setRatingLoading(true);
    try {
      const res = await base44.functions.invoke("updateTicketStatus", {
        ticketId: ticket.id,
        status: pendingStatus,
        satisfaction_rating: rating,
      });
      if (res.data?.error) throw new Error(res.data.error);
      setCurrentTicket({ ...currentTicket, status: pendingStatus, ...(rating ? { satisfaction_rating: rating } : {}) });
      toast({
        title: "Chamado concluído",
        description: rating
          ? `Obrigado pela avaliação! Chamado marcado como ${STATUS_CONFIG[pendingStatus]?.label}.`
          : `Chamado marcado como ${STATUS_CONFIG[pendingStatus]?.label}. A avaliação poderá ser enviada depois.`,
      });
      setPendingStatus(null);
    } catch (err) {
      toast({ title: "Erro ao atualizar status", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setRatingLoading(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    setUpdatingStatus(true);
    try {
      const res = await base44.functions.invoke("updateTicketStatus", {
        ticketId: ticket.id,
        status: newStatus,
      });
      if (res.data?.error) throw new Error(res.data.error);
      setCurrentTicket({ ...currentTicket, status: newStatus });
      toast({ title: "Status atualizado", description: `Chamado marcado como ${STATUS_CONFIG[newStatus]?.label || newStatus}.` });
    } catch (err) {
      toast({ title: "Erro ao atualizar status", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleServiceTypeChange = async (newType) => {
    setUpdatingServiceType(true);
    try {
      const res = await base44.functions.invoke("updateTicketStatus", {
        ticketId: ticket.id,
        service_type: newType,
      });
      if (res.data?.error) throw new Error(res.data.error);
      setCurrentTicket({ ...currentTicket, service_type: newType });
      toast({ title: "Atendimento definido", description: `Chamado marcado como ${SERVICE_TYPE_CONFIG[newType]?.label}.` });
    } catch (err) {
      toast({ title: "Erro ao definir atendimento", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setUpdatingServiceType(false);
    }
  };

  useEffect(() => {
    setScheduledDateInput(isoToLocalInput(currentTicket?.scheduled_date));
  }, [ticket.id, currentTicket?.scheduled_date]);

  const handleSaveSchedule = async () => {
    setSavingSchedule(true);
    try {
      const iso = scheduledDateInput ? new Date(scheduledDateInput).toISOString() : null;
      await base44.entities.SupportTicket.update(ticket.id, { scheduled_date: iso });
      setCurrentTicket((prev) => ({ ...prev, scheduled_date: iso }));
      toast({
        title: iso ? "Chamado agendado" : "Agendamento removido",
        description: iso
          ? `O SLA passa a contar a partir de ${fmtDateTime(iso)}.`
          : "O SLA volta a contar desde a abertura do chamado.",
      });
    } catch (err) {
      toast({ title: "Erro ao salvar agendamento", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleAgendaCard = async () => {
    setAgendaCardLoading(true);
    try {
      let cardId = currentTicket.agenda_card_id;
      if (!cardId) {
        const response = await base44.functions.invoke("agendaBoard", { action: "createCardFromTicket", ticket_id: currentTicket.id });
        if (response.data?.error) throw new Error(response.data.error);
        cardId = response.data?.card?.id;
        setCurrentTicket((current) => ({ ...current, agenda_card_id: cardId }));
        toast({ title: "Cartão criado", description: "O chamado foi vinculado à Agenda Sentix." });
      }
      if (cardId) {
        window.localStorage.setItem("sentix-agenda-open-card", cardId);
        window.location.assign(window.location.pathname.startsWith("/m") ? "/m/agenda" : "/intranet/agenda");
      }
    } catch (error) {
      toast({ title: "Erro ao criar cartão", description: error.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setAgendaCardLoading(false);
    }
  };

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-foreground/40 p-2 backdrop-blur-sm sm:p-4"
      onClick={onClose}
      data-tour="ticket-conversation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-conversation-title"
        tabIndex={-1}
        className="flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] min-h-0 w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl sm:h-[90dvh] sm:max-h-[900px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              {currentTicket.ticket_number && (
                <span className="font-mono-tech text-xs text-primary font-semibold bg-primary/10 px-2 py-0.5 rounded-full">
                  {currentTicket.ticket_number}
                </span>
              )}
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_CONFIG[currentTicket.status]?.className}`}>
                {STATUS_CONFIG[currentTicket.status]?.label}
              </span>
              <span className="text-xs text-foreground/50">{currentTicket.category}</span>
              <span className="text-xs text-foreground/50">· Prioridade {currentTicket.priority}</span>
              {currentTicket.status === "reopened" && (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-700 border border-amber-200">
                  <AlertCircle className="w-3 h-3" />
                  Reincidente
                </span>
              )}
              {currentTicket.timer_status === "completed" && currentTicket.billable_time_ms > 0 && (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold bg-green-600 text-white">
                  <TimerIcon className="w-3 h-3" />
                  Faturável: {formatBillable(currentTicket.billable_time_ms)}
                </span>
              )}
              {currentTicket.service_type && SERVICE_TYPE_CONFIG[currentTicket.service_type] && (
                <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${SERVICE_TYPE_CONFIG[currentTicket.service_type].className}`}>
                  {(() => { const Icon = SERVICE_TYPE_CONFIG[currentTicket.service_type].icon; return <Icon className="w-3 h-3" />; })()}
                  {SERVICE_TYPE_CONFIG[currentTicket.service_type].label}
                </span>
              )}
              {currentTicket.scheduled_date && (
                <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${isTicketScheduled(currentTicket, now) ? "bg-indigo-100 text-indigo-700 border border-indigo-200" : "bg-slate-100 text-slate-500"}`}>
                  <CalendarClock className="w-3 h-3" />
                  Agendado {fmtDateTime(currentTicket.scheduled_date)}
                </span>
              )}
            </div>
            <h3 id="ticket-conversation-title" className="text-lg font-heading font-bold text-foreground truncate">{currentTicket.subject}</h3>
          </div>
          <button onClick={onClose} aria-label="Fechar chamado" className="p-2 rounded-md hover:bg-secondary transition-colors shrink-0" data-tour="ticket-conversation-close">
            <X className="w-5 h-5 text-foreground/50" />
          </button>
        </div>

        {/* Service type controls - admin only */}
        {isAdmin && (
          <div className="flex items-center gap-2 px-5 py-2 border-b border-border bg-secondary/10 shrink-0 flex-wrap">
            <span className="text-xs font-semibold text-foreground/60 inline-flex items-center gap-1">
              <Wrench className="w-3 h-3" />
              Tipo de Atendimento:
            </span>
            <button
              onClick={() => handleServiceTypeChange("remoto")}
              disabled={updatingServiceType}
              className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border transition-colors disabled:opacity-50 ${
                currentTicket.service_type === "remoto"
                  ? "border-purple-500 bg-purple-50 text-purple-700 font-semibold"
                  : "border-border text-foreground/60 hover:border-purple-400 hover:text-purple-700"
              }`}
            >
              <Monitor className="w-3 h-3" />
              Remoto
            </button>
            <button
              onClick={() => handleServiceTypeChange("local")}
              disabled={updatingServiceType}
              className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border transition-colors disabled:opacity-50 ${
                currentTicket.service_type === "local"
                  ? "border-orange-500 bg-orange-50 text-orange-700 font-semibold"
                  : "border-border text-foreground/60 hover:border-orange-400 hover:text-orange-700"
              }`}
            >
              <MapPin className="w-3 h-3" />
              Local
            </button>
            {updatingServiceType && <Loader2 className="w-3 h-3 animate-spin text-foreground/40" />}
            {!currentTicket.service_type && (
              <span className="text-xs text-foreground/40 ml-auto">Não definido</span>
            )}
            <select
              value={currentTicket.assigned_technician || ""}
              onChange={(e) => handleAssignTechnician(e.target.value)}
              disabled={assigningTech}
              className="ml-auto text-xs px-2.5 py-1 rounded-md border border-border bg-background text-foreground/70 hover:border-primary focus:outline-none focus:border-primary disabled:opacity-50"
              title="Atribuir técnico ao chamado"
            >
              <option value="">Técnico: não atribuído</option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.email}>{tech.full_name || tech.display_name || tech.email}</option>
              ))}
            </select>
            {assigningTech && <Loader2 className="w-3 h-3 animate-spin text-foreground/40" />}
            <div className="flex items-center gap-1.5">
              <CalendarClock className="w-3 h-3 text-foreground/40" aria-hidden="true" />
              <input
                type="datetime-local"
                value={scheduledDateInput}
                onChange={(e) => setScheduledDateInput(e.target.value)}
                className="text-xs px-2 py-1 rounded-md border border-border bg-background text-foreground/70 focus:outline-none focus:border-primary"
                title="Agendar execução do chamado — o SLA conta a partir desta data"
                aria-label="Data agendada para execução do chamado"
              />
              <button
                type="button"
                onClick={handleSaveSchedule}
                disabled={savingSchedule}
                className="text-xs px-2.5 py-1 rounded-md border border-border text-foreground/70 hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
              >
                {savingSchedule ? <Loader2 className="w-3 h-3 animate-spin" /> : "Salvar agendamento"}
              </button>
            </div>
            <button onClick={handleAgendaCard} disabled={agendaCardLoading} className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-primary/30 text-primary hover:bg-primary/5 transition-colors disabled:opacity-50">
              {agendaCardLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Columns3 className="w-3 h-3" />}
              {currentTicket.agenda_card_id ? "Abrir cartão" : "Transformar em cartão"}
            </button>
          </div>
        )}

        {/* Status controls for all users */}
        <div className="flex items-center gap-2 px-5 py-2 border-b border-border bg-secondary/20 shrink-0 flex-wrap" data-tour="ticket-status-actions">
          {isLocked ? (
            <>
              <span className="text-xs font-semibold text-foreground/60">Chamado bloqueado:</span>
              <button
                onClick={handleReopen}
                disabled={updatingStatus}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-primary text-primary hover:bg-primary hover:text-white transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                Reabrir Chamado
              </button>
            </>
          ) : isServiceCompleted ? (
            <>
              <span className="text-xs font-semibold text-teal-700">O atendimento foi concluído pelo técnico.</span>
              <button
                onClick={() => requestStatusChange("resolved")}
                disabled={updatingStatus}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-green-600 text-green-700 hover:bg-green-600 hover:text-white transition-colors disabled:opacity-50 font-semibold"
              >
                Finalizar e Avaliar
              </button>
              {isAdmin && (
                <button
                  onClick={handleReopen}
                  disabled={updatingStatus}
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border border-border text-foreground/60 hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reabrir
                </button>
              )}
            </>
          ) : (
            <>
              <span className="text-xs font-semibold text-foreground/60">Alterar status:</span>
              {canChangeInProgress && (
                <button
                  onClick={() => handleStatusChange("in_progress")}
                  disabled={updatingStatus}
                  className="text-xs px-2.5 py-1 rounded-md border border-border hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
                >
                  Em Andamento
                </button>
              )}
              <button
                onClick={() => requestStatusChange("resolved")}
                disabled={updatingStatus}
                className="text-xs px-2.5 py-1 rounded-md border border-border hover:border-green-600 hover:text-green-700 transition-colors disabled:opacity-50"
              >
                Resolver
              </button>
              <button
                onClick={() => requestStatusChange("closed")}
                disabled={updatingStatus}
                className="text-xs px-2.5 py-1 rounded-md border border-border hover:border-foreground hover:text-foreground transition-colors disabled:opacity-50"
              >
                Fechar
              </button>
            </>
          )}
        </div>

        {/* Checklist */}
        <TicketChecklist ticket={currentTicket} onUpdate={setCurrentTicket} />

        {/* History panel */}
        <TicketHistoryPanel ticket={currentTicket} />

        {/* Messages */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-5" data-tour="ticket-messages">
          {/* Solicitant info */}
          {(currentTicket.opened_by_name || currentTicket.opened_by_email || currentTicket.opened_by_phone) && (
            <div className="rounded-lg bg-secondary/30 border border-border px-4 py-3">
              <div className="text-xs font-semibold text-foreground/60 mb-1.5">Solicitante</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground/70">
                {currentTicket.opened_by_name && (
                  <span><strong>Nome:</strong> {currentTicket.opened_by_name}</span>
                )}
                {currentTicket.opened_by_email && (
                  <span><strong>E-mail:</strong> {currentTicket.opened_by_email}</span>
                )}
                {currentTicket.opened_by_phone && (
                  <span><strong>Telefone:</strong> {currentTicket.opened_by_phone}</span>
                )}
              </div>
            </div>
          )}

          {/* Linked asset info */}
          {linkedAsset && (
            <div className="rounded-lg bg-secondary/30 border border-border px-4 py-3">
              <div className="text-xs font-semibold text-foreground/60 mb-1.5 flex items-center gap-1">
                <Monitor className="w-3 h-3" /> Máquina Vinculada
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground/70">
                <span><strong>Hostname:</strong> {linkedAsset.hostname}</span>
                {linkedAsset.ip_local && <span><strong>IP:</strong> {linkedAsset.ip_local}</span>}
                {linkedAsset.operating_system && <span><strong>SO:</strong> {linkedAsset.operating_system}</span>}
                {linkedAsset.cpu && <span><strong>CPU:</strong> {linkedAsset.cpu}</span>}
                {linkedAsset.ram && <span><strong>RAM:</strong> {linkedAsset.ram}</span>}
                {linkedAsset.logged_in_user && <span><strong>Usuário:</strong> {linkedAsset.logged_in_user}</span>}
              </div>
            </div>
          )}

          {/* Remote Access */}
          {isAdmin && <RemoteAccessButton asset={linkedAsset} />}

          {/* Original ticket description */}
          <div className="flex justify-start">
            <div className="max-w-[80%]">
              <div className="text-xs text-foreground/50 mb-1">
                {currentTicket.opened_by_name || "Cliente"} · {fmtDateTime(currentTicket.created_date)}
              </div>
              <div className="rounded-2xl rounded-tl-sm bg-secondary/40 border border-border px-4 py-3">
                <p className="text-sm text-foreground whitespace-pre-wrap">{currentTicket.description}</p>
                {currentTicket.attachments?.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {currentTicket.attachments.map((att, idx) => (
                      <a key={idx} href={att.file_url} target="_blank" rel="noopener noreferrer" className="block rounded-lg overflow-hidden border border-border hover:border-primary/40 transition-colors">
                        {isImage(att.file_type) ? (
                          <img src={att.file_url} alt={att.file_name} className="w-full h-24 object-cover" />
                        ) : isVideo(att.file_type) ? (
                          <div className="w-full h-24 bg-secondary flex items-center justify-center">
                            <Video className="w-6 h-6 text-foreground/40" />
                          </div>
                        ) : (
                          <div className="w-full h-24 bg-secondary flex items-center justify-center">
                            <FileText className="w-6 h-6 text-foreground/40" />
                          </div>
                        )}
                        <div className="text-[10px] text-foreground/60 truncate px-1 py-0.5 bg-secondary/30">{att.file_name}</div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-6 text-sm text-foreground/50">Carregando mensagens...</div>
          ) : (
            visibleMessages.map((msg) => {
              const isOwn = msg.author_email === user?.email;
              const isTech = msg.author_role === "admin";
              const isInternal = msg.is_internal;
              const canDelete = isOwn && (now - new Date(msg.created_date).getTime()) < 5 * 60 * 1000;
              return (
                <div key={msg.id} className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[80%] ${isOwn ? "items-end" : "items-start"} flex flex-col`}>
                    <div className={`text-xs text-foreground/50 mb-1 ${isOwn ? "text-right" : ""} flex items-center gap-1.5`}>
                      {isOwn ? "Você" : msg.author_name}
                      {isTech && !isOwn ? " · Técnico" : ""}
                      {" · "}
                      {fmtDateTime(msg.created_date)}
                      {isInternal && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold border border-amber-200">
                          <StickyNote className="w-2.5 h-2.5" />
                          Nota Interna
                        </span>
                      )}
                    </div>
                    <div
                      className={`rounded-2xl px-4 py-3 ${
                        isInternal
                          ? "rounded-tl-sm bg-amber-50 border border-amber-300"
                          : isOwn
                            ? "rounded-tr-sm bg-primary text-white"
                            : "rounded-tl-sm bg-secondary/40 border border-border"
                      }`}
                    >
                      <p className={`text-sm whitespace-pre-wrap ${isInternal ? "text-foreground" : isOwn ? "text-white" : "text-foreground"}`}>
                        {msg.content}
                      </p>
                      {msg.attachments?.length > 0 && (
                        <div className="mt-2 grid grid-cols-2 gap-1.5">
                          {msg.attachments.map((att, idx) => (
                            <a key={idx} href={att.file_url} target="_blank" rel="noopener noreferrer" className={`block rounded-lg overflow-hidden border transition-colors ${
                              isInternal
                                ? "border-amber-200 hover:border-amber-400"
                                : isOwn
                                  ? "border-white/20 hover:border-white/50"
                                  : "border-border hover:border-primary/40"
                            }`}>
                              {isImage(att.file_type) ? (
                                <img src={att.file_url} alt={att.file_name} className="w-full h-20 object-cover" />
                              ) : isVideo(att.file_type) ? (
                                <div className="w-full h-20 bg-black/20 flex items-center justify-center">
                                  <Video className="w-5 h-5 text-white/60" />
                                </div>
                              ) : (
                                <div className="w-full h-20 bg-black/20 flex items-center justify-center">
                                   <FileText className="w-5 h-5 text-white/60" />
                                 </div>
                              )}
                              <div className={`text-[10px] truncate px-1 py-0.5 ${isOwn ? "bg-black/20 text-white/70" : "bg-secondary/30 text-foreground/60"}`}>{att.file_name}</div>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                    {canDelete && (
                      <button
                        onClick={() => handleDeleteMessage(msg.id)}
                        disabled={deletingMsgId === msg.id}
                        className={`mt-1 inline-flex items-center gap-1 text-[10px] text-foreground/40 hover:text-destructive transition-colors disabled:opacity-50 ${isOwn ? "self-end" : "self-start"}`}
                      >
                        {deletingMsgId === msg.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                        Excluir
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Message input or locked notice */}
        {isLocked ? (
          <div className="p-4 border-t border-border shrink-0 text-center">
            <Lock className="w-5 h-5 text-foreground/30 mx-auto mb-1" />
            <p className="text-xs text-foreground/50">
              Chamado resolvido. Clique em "Reabrir Chamado" para enviar novas mensagens.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSend}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            className={`p-4 border-t border-t-2 shrink-0 transition-colors ${isDragging ? "bg-primary/5 border-primary" : "border-border"}`}
            data-tour="ticket-reply"
          >
            {isDragging && (
              <div className="mb-2 rounded-lg border-2 border-dashed border-primary/50 bg-primary/5 px-4 py-3 text-center">
                <Paperclip className="w-4 h-4 text-primary mx-auto mb-1" />
                <p className="text-xs text-primary font-semibold">Solte os arquivos aqui para anexar</p>
              </div>
            )}
            {messageAttachments.length > 0 && (
              <div className="flex gap-2 mb-2 flex-wrap">
                {messageAttachments.map((att, idx) => (
                  <div key={idx} className="relative group rounded-lg border border-border overflow-hidden w-16 h-16">
                    {isImage(att.file_type) ? (
                      <img src={att.file_url} alt={att.file_name} className="w-full h-full object-cover" />
                    ) : isVideo(att.file_type) ? (
                      <div className="w-full h-full bg-secondary flex items-center justify-center">
                        <Video className="w-5 h-5 text-foreground/40" />
                      </div>
                    ) : (
                      <div className="w-full h-full bg-secondary flex items-center justify-center">
                        <FileText className="w-5 h-5 text-foreground/40" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveMsgAttachment(idx)}
                      className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-foreground/60 text-white"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <input
                ref={msgFileInputRef}
                type="file"
                multiple
                onChange={handleMsgFileSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => msgFileInputRef.current?.click()}
                disabled={uploadingMsgFiles}
                className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-border text-foreground/60 hover:border-primary hover:text-primary transition-colors disabled:opacity-50 shrink-0"
                title="Anexar arquivos"
              >
                {uploadingMsgFiles ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
              </button>
              {isAdmin && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowTemplates((v) => !v)}
                    className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-border text-foreground/60 hover:border-primary hover:text-primary transition-colors shrink-0"
                    title="Modelos de resposta"
                  >
                    <MessageSquareText className="w-4 h-4" />
                  </button>
                  {showTemplates && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowTemplates(false)} />
                      <div className="absolute bottom-12 left-0 z-50 w-64 max-h-64 overflow-y-auto bg-card rounded-lg border border-border shadow-lg">
                        <div className="px-3 py-2 bg-secondary/50 border-b border-border">
                          <span className="text-xs font-semibold text-foreground/70 uppercase tracking-wide">Modelos de Resposta</span>
                        </div>
                        {RESPONSE_TEMPLATES.map((tpl, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setContent((prev) => prev ? prev + "\n\n" + tpl.content : tpl.content);
                              setShowTemplates(false);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-secondary/50 transition-colors border-b border-border last:border-b-0"
                          >
                            <div className="text-xs font-semibold text-foreground">{tpl.label}</div>
                            <div className="text-[11px] text-foreground/50 line-clamp-2 mt-0.5">{tpl.content}</div>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
              {isStaff && (
                <button
                  type="button"
                  onClick={() => setIsInternalMode((v) => !v)}
                  className={`inline-flex items-center justify-center w-10 h-10 rounded-md border transition-colors shrink-0 ${
                    isInternalMode
                      ? "border-amber-500 bg-amber-50 text-amber-700"
                      : "border-border text-foreground/60 hover:border-amber-400 hover:text-amber-600"
                  }`}
                  title={isInternalMode ? "Modo nota interna ativo (não enviado ao cliente)" : "Nota interna"}
                >
                  <StickyNote className="w-4 h-4" />
                </button>
              )}
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={2}
                placeholder={isInternalMode ? "Escreva uma nota interna (visível apenas para técnicos)..." : "Escreva uma mensagem..."}
                className={`flex-1 rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 transition-colors resize-none ${
                  isInternalMode
                    ? "border-amber-400 bg-amber-50/50 focus:ring-amber-300/40 focus:border-amber-500"
                    : "border-input bg-background focus:ring-primary/30 focus:border-primary"
                }`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend(e);
                  }
                }}
              />
              <button
                type="submit"
                disabled={(!content.trim() && messageAttachments.length === 0) || sending}
                className={`inline-flex items-center justify-center w-10 h-10 rounded-md text-white font-semibold transition-colors disabled:opacity-50 shrink-0 ${
                  isInternalMode ? "bg-amber-600 hover:bg-amber-700" : "bg-primary hover:bg-primary/90"
                }`}
                title={isInternalMode ? "Salvar nota interna" : "Enviar mensagem"}
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : isInternalMode ? <StickyNote className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </form>
        )}

      </div>
    </div>

    {pendingStatus && (
      <TicketRatingModal
        ticket={currentTicket}
        loading={ratingLoading}
        onConfirm={handleRatingConfirm}
        onCancel={() => setPendingStatus(null)}
      />
    )}
    </>
  );
}