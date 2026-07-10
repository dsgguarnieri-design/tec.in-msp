import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { ArrowLeft, Pencil, Trash2, Upload, FileText, Download, Eye, Mail, Phone, Building2, StickyNote, Send, Image as ImageIcon, Loader2 } from "lucide-react";
import ClientForm from "@/components/tecin/ClientForm";
import DocumentViewer from "@/components/tecin/DocumentViewer";
import SupportTicketForm from "@/components/tecin/SupportTicketForm";
import MobileSupportTickets from "@/components/mobile/MobileSupportTickets";

export default function MobileClientDetail() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const isGestor = user?.role === "gestor";
  const canEditCompany = isAdmin || isGestor;
  const { id } = useParams();
  const [client, setClient] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("tickets");
  const [formOpen, setFormOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [docDesc, setDocDesc] = useState("");
  const [file, setFile] = useState(null);
  const [noteContent, setNoteContent] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [viewingDoc, setViewingDoc] = useState(null);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [ticketsRefresh, setTicketsRefresh] = useState(0);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      await base44.functions.invoke("updateClientLogo", { client_id: id, logo_url: file_url });
      loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setUploadingLogo(false);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const c = await base44.entities.Client.get(id);
      setClient(c);
      const docs = await base44.entities.ClientDocument.filter({ client_id: id }, "-created_date", 100);
      setDocuments(docs);
      const nts = await base44.entities.ClientNote.filter({ client_id: id }, "-created_date", 100);
      setNotes(nts);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [id]);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      await base44.entities.ClientDocument.create({
        client_id: id, file_url, file_name: file.name, description: docDesc, shared_with: client.shared_with || [],
      });
      setFile(null); setDocDesc(""); e.target.reset();
      await base44.functions.invoke('sendUploadEmail', {
        clientName: client.name, authorName: user?.display_name || user?.full_name || user?.email || 'Usuário', fileName: file.name, description: docDesc,
      }).catch(err => console.error("Erro ao enviar e-mail:", err));
      loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadDoc = async (doc) => {
    try {
      const res = await fetch(doc.file_url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl; a.download = doc.file_name || "documento";
      document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(blobUrl);
    } catch (err) {
      window.open(doc.file_url, "_blank");
    }
  };

  const handleDeleteDoc = async (docId) => {
    if (!confirm("Excluir este documento?")) return;
    await base44.entities.ClientDocument.delete(docId);
    loadData();
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setSavingNote(true);
    try {
      await base44.entities.ClientNote.create({
        client_id: id, content: noteContent.trim(), author_name: user?.display_name || user?.full_name || user?.email || "Usuário", shared_with: client.shared_with || [],
      });
      await base44.functions.invoke('sendNoteEmail', {
        clientName: client.name, authorName: user?.display_name || user?.full_name || user?.email || "Usuário", content: noteContent.trim(),
      }).catch(err => console.error("Erro ao enviar e-mail:", err));
      setNoteContent("");
      loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    if (!confirm("Excluir esta anotação?")) return;
    await base44.entities.ClientNote.delete(noteId);
    loadData();
  };

  if (loading) return <div className="text-center py-12 text-foreground/50">Carregando...</div>;
  if (!client) return (
    <div className="text-center py-12">
      <p className="text-foreground/50 mb-4">Empresa não encontrada.</p>
      <Link to="/m" className="text-primary font-semibold">Voltar</Link>
    </div>
  );

  const tabs = [
    { key: "tickets", label: "Chamados" },
    { key: "info", label: "Info" },
    { key: "docs", label: "Arquivos" },
    { key: "notes", label: "Notas" },
  ];

  return (
    <div>
      <Link to="/m" className="inline-flex items-center gap-1.5 text-sm text-foreground/60 mb-3">
        <ArrowLeft className="w-4 h-4" /> Voltar
      </Link>

      {/* Client header */}
      <div className="bg-white rounded-xl border border-border p-4 mb-4">
        <div className="flex items-start gap-3">
          {client.logo_url ? (
            <div className="w-16 h-16 rounded-lg border border-border bg-secondary/30 flex items-center justify-center overflow-hidden shrink-0">
              <img src={client.logo_url} alt="Logo" className="w-full h-full object-contain" />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-lg border border-border bg-secondary/30 flex items-center justify-center shrink-0">
              <ImageIcon className="w-6 h-6 text-foreground/20" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-heading font-bold text-foreground truncate">{client.name}</h1>
            {client.company && <div className="text-xs text-foreground/50 truncate">{client.company}</div>}
            {canEditCompany && (
              <label className="inline-flex items-center gap-1 mt-1 text-xs text-primary cursor-pointer">
                {uploadingLogo ? (
                  <><Loader2 className="w-3 h-3 animate-spin" /> Enviando...</>
                ) : (
                  <><Upload className="w-3 h-3" /> {client.logo_url ? "Trocar logo" : "Add logo"}</>
                )}
                <input type="file" accept="image/*" onChange={handleLogoUpload} disabled={uploadingLogo} className="hidden" />
              </label>
            )}
          </div>
          {canEditCompany && (
            <button onClick={() => setFormOpen(true)} className="p-2 rounded-md border border-border text-foreground/60 active:border-primary shrink-0">
              <Pencil className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 bg-white rounded-lg border border-border p-1">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 py-2 rounded-md text-xs font-semibold transition-colors ${activeTab === tab.key ? "bg-primary text-white" : "text-foreground/60"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "tickets" && (
        <MobileSupportTickets client={client} refreshTrigger={ticketsRefresh} onOpenNewTicket={() => setTicketOpen(true)} />
      )}

      {activeTab === "info" && (
        <div className="bg-white rounded-xl border border-border p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm">
            <Building2 className="w-4 h-4 text-primary shrink-0" />
            <span className="text-foreground/60">Empresa:</span>
            <span className="font-medium text-foreground">{client.company || "—"}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Mail className="w-4 h-4 text-primary shrink-0" />
            <span className="text-foreground/60">E-mail:</span>
            <span className="font-medium text-foreground break-all">{client.email || "—"}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Phone className="w-4 h-4 text-primary shrink-0" />
            <span className="text-foreground/60">Telefone:</span>
            <span className="font-medium text-foreground">{client.phone || "—"}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-foreground/60">Status:</span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${client.status === "active" ? "bg-primary/10 text-primary" : "bg-secondary text-foreground/50"}`}>
              {client.status === "active" ? "Ativo" : "Inativo"}
            </span>
          </div>
          {client.observations && (
            <div className="pt-3 border-t border-border">
              <div className="text-xs font-semibold text-foreground/60 mb-1">Observações</div>
              <p className="text-sm text-foreground/70 whitespace-pre-wrap">{client.observations}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === "docs" && (
        <div className="bg-white rounded-xl border border-border p-4">
          <form onSubmit={handleUpload} className="border border-dashed border-border rounded-lg p-3 mb-4">
            <div className="space-y-2 mb-3">
              <input type="file" onChange={e => setFile(e.target.files[0])} className="text-sm w-full" />
              <input type="text" value={docDesc} onChange={e => setDocDesc(e.target.value)} placeholder="Descrição (opcional)" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
            </div>
            <button type="submit" disabled={!file || uploading} className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-md bg-primary text-white font-semibold text-sm disabled:opacity-50">
              <Upload className="w-4 h-4" /> {uploading ? "Enviando..." : "Enviar Arquivo"}
            </button>
          </form>

          {documents.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
              <p className="text-sm text-foreground/50">Nenhum documento.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {documents.map(doc => (
                <div key={doc.id} className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-primary shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-foreground truncate">{doc.file_name}</div>
                      {doc.description && <div className="text-xs text-foreground/50 truncate">{doc.description}</div>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => setViewingDoc(doc)} className="p-2 rounded-md active:bg-secondary" title="Ver"><Eye className="w-4 h-4 text-foreground/50" /></button>
                    <button onClick={() => handleDownloadDoc(doc)} className="p-2 rounded-md active:bg-secondary" title="Baixar"><Download className="w-4 h-4 text-foreground/50" /></button>
                    {(isAdmin || doc.created_by_id === user?.id) && (
                      <button onClick={() => handleDeleteDoc(doc.id)} className="p-2 rounded-md active:bg-destructive/10" title="Excluir"><Trash2 className="w-4 h-4 text-destructive" /></button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "notes" && (
        <div className="bg-white rounded-xl border border-border p-4">
          <form onSubmit={handleAddNote} className="mb-4">
            <textarea value={noteContent} onChange={e => setNoteContent(e.target.value)} rows={3} placeholder="Escreva uma anotação..." className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm mb-2 resize-none" />
            <button type="submit" disabled={!noteContent.trim() || savingNote} className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-md bg-primary text-white font-semibold text-sm disabled:opacity-50">
              <Send className="w-4 h-4" /> {savingNote ? "Salvando..." : "Adicionar"}
            </button>
          </form>

          {notes.length === 0 ? (
            <div className="text-center py-8">
              <StickyNote className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
              <p className="text-sm text-foreground/50">Nenhuma anotação.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {notes.map(note => (
                <div key={note.id} className="rounded-lg border border-border p-3 bg-secondary/20">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <StickyNote className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm text-foreground whitespace-pre-wrap">{note.content}</p>
                        <div className="text-[10px] text-foreground/40 mt-1.5">
                          {note.author_name || note.created_by || "Usuário"} · {new Date(note.created_date).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                        </div>
                      </div>
                    </div>
                    {(isAdmin || note.created_by_id === user?.id) && (
                      <button onClick={() => handleDeleteNote(note.id)} className="p-1.5 rounded-md active:bg-destructive/10 shrink-0"><Trash2 className="w-3.5 h-3.5 text-destructive" /></button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ClientForm client={client} open={formOpen} onOpenChange={setFormOpen} onSaved={loadData} />
      {viewingDoc && <DocumentViewer doc={viewingDoc} onClose={() => setViewingDoc(null)} />}
      <SupportTicketForm client={client} open={ticketOpen} onOpenChange={setTicketOpen} onTicketCreated={() => setTicketsRefresh(t => t + 1)} />
    </div>
  );
}