import React, { useState, useEffect, useRef, useMemo } from "react";
import { X, LifeBuoy, Loader2, CheckCircle, Paperclip, Video, FileText, Trash2, User, Monitor, CalendarClock } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useIsDemoMode } from "@/contexts/DemoModeContext";

const CATEGORIES = [
  "Acesso & Permissões",
  "Backup & Restauração",
  "Conectividade & Rede",
  "Hardware",
  "Infraestrutura & Servidores",
  "Microsoft 365 / Google Workspace",
  "Segurança & Ransomware",
  "Softwares",
  "Suporte em Geral",
  "Outro",
];

const PRIORITIES = [
  { value: "Baixa", label: "Baixa", desc: "Sem urgência" },
  { value: "Média", label: "Média", desc: "Impacto moderado" },
  { value: "Alta", label: "Alta", desc: "Impacto significativo" },
  { value: "Crítica", label: "Crítica", desc: "Operação parada" },
];

export default function AdminCreateTicketForm({ clients, onClose, onTicketCreated }) {
  const isDemoMode = useIsDemoMode();
  const [selectedClientId, setSelectedClientId] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [assetId, setAssetId] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [assets, setAssets] = useState([]);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [priority, setPriority] = useState("Média");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [ticketNumber, setTicketNumber] = useState("");
  const [error, setError] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const fileInputRef = useRef(null);

  const selectedClient = clients.find(c => c.id === selectedClientId);

  const userOptions = useMemo(() => {
    if (!selectedClient) return [];
    const emails = new Set();
    if (selectedClient.email) emails.add(selectedClient.email);
    (selectedClient.shared_with || []).forEach(e => { if (e) emails.add(e); });
    return Array.from(emails);
  }, [selectedClient]);

  useEffect(() => {
    if (!selectedClientId) { setAssets([]); setAssetId(""); setUserEmail(""); return; }
    setLoadingAssets(true);
    base44.entities.Asset.filter({
      client_id: selectedClientId,
      ...(isDemoMode ? { is_demo: true } : { is_demo: { $ne: true } }),
    }, "-updated_date", 200)
      .then(setAssets)
      .catch(() => setAssets([]))
      .finally(() => setLoadingAssets(false));
  }, [selectedClientId, isDemoMode]);

  const isImage = (type) => type?.startsWith("image/");
  const isVideo = (type) => type?.startsWith("video/");

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingFiles(true);
    setError("");
    try {
      const uploaded = [];
      for (const file of files) {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        uploaded.push({ file_url, file_name: file.name, file_type: file.type });
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError("Erro ao enviar anexo. Tente novamente.");
    } finally {
      setUploadingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveAttachment = (index) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedClientId || !userEmail || !subject.trim() || !description.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await base44.functions.invoke("sendSupportTicket", {
        clientId: selectedClientId,
        clientName: selectedClient?.name,
        clientCompany: selectedClient?.company,
        clientEmail: selectedClient?.email,
        clientPhone: selectedClient?.phone,
        sharedWith: selectedClient?.shared_with || [],
        category,
        priority,
        subject: subject.trim(),
        description: description.trim(),
        userName: userEmail.split("@")[0],
        userEmail,
        attachments,
        assetId,
        scheduledDate,
      });
      if (res.data?.error) throw new Error(res.data.error);
      setTicketNumber(res.data?.ticket_number || "");
      setSuccess(true);
      onTicketCreated?.();
    } catch (err) {
      setError(err.message || "Erro ao abrir chamado.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4" onClick={handleClose}>
      <div
        className="w-full max-w-lg bg-card rounded-2xl border border-border shadow-xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {success ? (
          <div className="p-8 text-center">
            <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-7 h-7 text-primary" />
            </div>
            <h3 className="text-xl font-heading font-bold text-foreground mb-2">Chamado aberto!</h3>
            {ticketNumber && (
              <div className="mb-4">
                <span className="font-mono-tech text-lg font-bold text-primary bg-primary/10 px-3 py-1 rounded-md">
                  {ticketNumber}
                </span>
              </div>
            )}
            <p className="text-sm text-foreground/60 mb-6">
              O chamado foi criado e adicionado à fila de atendimentos.
            </p>
            <button
              onClick={handleClose}
              className="liquid-fill relative inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-colors"
            >
              Fechar
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between p-6 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <LifeBuoy className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h3 className="text-lg font-heading font-bold text-foreground">Novo Chamado</h3>
                  <p className="text-xs text-foreground/50">Criar chamado para qualquer empresa</p>
                </div>
              </div>
              <button onClick={handleClose} className="p-2 rounded-md hover:bg-secondary transition-colors" title="Fechar">
                <X className="w-5 h-5 text-foreground/50" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Empresa */}
              <div>
                <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Empresa *</label>
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  required
                >
                  <option value="">Selecione uma empresa...</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>{c.name}{c.company ? ` (${c.company})` : ""}</option>
                  ))}
                </select>
              </div>

              {/* Usuário + Máquina */}
              {selectedClientId && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center gap-1 text-xs font-semibold text-foreground/70 mb-1.5">
                      <User className="w-3 h-3" /> Usuário *
                    </label>
                    <select
                      value={userEmail}
                      onChange={(e) => { setUserEmail(e.target.value); setAssetId(""); }}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                      required
                    >
                      <option value="">Selecione...</option>
                      {userOptions.map(email => (
                        <option key={email} value={email}>{email}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-xs font-semibold text-foreground/70 mb-1.5">
                      <Monitor className="w-3 h-3" /> Máquina
                      <span className="text-foreground/40 font-normal">(opcional)</span>
                    </label>
                    {loadingAssets ? (
                      <div className="flex items-center gap-2 text-xs text-foreground/50 px-3 py-2 border border-input rounded-md">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Carregando...
                      </div>
                    ) : assets.length === 0 ? (
                      <div className="text-xs text-foreground/40 px-3 py-2 border border-input rounded-md bg-secondary/20">
                        Nenhuma máquina cadastrada
                      </div>
                    ) : (
                      <select
                        value={assetId}
                        onChange={(e) => setAssetId(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                      >
                        <option value="">Sem máquina vinculada</option>
                        {assets.map(a => (
                          <option key={a.id} value={a.id}>
                            {a.hostname}{a.linked_user_email ? ` · ${a.linked_user_email}` : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              {/* Categoria + Prioridade */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Categoria</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Prioridade</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>{p.label} — {p.desc}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Agendar execução (opcional) */}
              <div>
                <label htmlFor="admin-ticket-scheduled-date" className="flex items-center gap-1 text-xs font-semibold text-foreground/70 mb-1.5">
                  <CalendarClock className="w-3 h-3" /> Agendar execução
                  <span className="text-foreground/40 font-normal">(opcional)</span>
                </label>
                <input
                  id="admin-ticket-scheduled-date"
                  type="datetime-local"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                />
                <p className="text-[11px] text-foreground/40 mt-1">
                  Se o serviço tem data marcada, o prazo de SLA só começa a contar a partir dela.
                </p>
              </div>

              {/* Assunto */}
              <div>
                <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Assunto *</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Resumo do problema"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  required
                />
              </div>

              {/* Descrição */}
              <div>
                <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Descrição *</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  placeholder="Descreva o problema com o máximo de detalhes possível..."
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors resize-none"
                  required
                />
              </div>

              {/* Anexos */}
              <div>
                <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Anexos</label>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingFiles}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-dashed border-border text-sm font-medium text-foreground/60 hover:border-primary hover:text-primary transition-colors w-full justify-center disabled:opacity-50"
                >
                  {uploadingFiles ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Enviando...</>
                  ) : (
                    <><Paperclip className="w-4 h-4" /> Selecionar arquivos</>
                  )}
                </button>
                {attachments.length > 0 && (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {attachments.map((att, idx) => (
                      <div key={idx} className="relative group rounded-lg border border-border overflow-hidden">
                        {isImage(att.file_type) ? (
                          <img src={att.file_url} alt={att.file_name} className="w-full h-20 object-cover" />
                        ) : isVideo(att.file_type) ? (
                          <div className="w-full h-20 bg-secondary flex items-center justify-center">
                            <Video className="w-6 h-6 text-foreground/40" />
                          </div>
                        ) : (
                          <div className="w-full h-20 bg-secondary flex items-center justify-center">
                            <FileText className="w-6 h-6 text-foreground/40" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(idx)}
                          className="absolute top-1 right-1 p-1 rounded-full bg-foreground/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <div className="absolute bottom-0 left-0 right-0 bg-foreground/60 text-white text-[10px] truncate px-1 py-0.5">
                          {att.file_name}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 rounded-md border border-border text-sm font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!selectedClientId || !userEmail || !subject.trim() || !description.trim() || submitting}
                  className="liquid-fill relative inline-flex items-center gap-2 px-5 py-2 rounded-md bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LifeBuoy className="w-4 h-4" />}
                  {submitting ? "Enviando..." : "Abrir Chamado"}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}