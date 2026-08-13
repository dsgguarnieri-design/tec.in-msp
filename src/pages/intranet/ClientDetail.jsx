import React, { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { usePermission } from "@/hooks/usePermission";
import { ArrowLeft, Pencil, Trash2, Upload, FileText, Download, Eye, Mail, Phone, Building2, StickyNote, Send, LifeBuoy, Image as ImageIcon, Loader2 } from "lucide-react";
import ClientForm from "@/components/tecin/ClientForm";
import DocumentViewer from "@/components/tecin/DocumentViewer";
import SupportTicketForm from "@/components/tecin/SupportTicketForm";
import SupportTicketsPanel from "@/components/tecin/SupportTicketsPanel";

export default function ClientDetail() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const canEditCompany = isAdmin;
  const { can } = usePermission();
  const canDocsWrite = can("documents.write");
  const { id } = useParams();
  const [client, setClient] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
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
        client_id: id,
        file_url,
        file_name: file.name,
        description: docDesc,
        shared_with: client.shared_with || [],
      });
      setFile(null);
      setDocDesc("");
      e.target.reset();
      await base44.functions.invoke('sendUploadEmail', {
        clientName: client.name,
        authorName: user?.full_name || user?.email || 'Usuário',
        fileName: file.name,
        description: docDesc,
      }).catch((err) => console.error("Erro ao enviar e-mail de upload:", err));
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
      a.href = blobUrl;
      a.download = doc.file_name || "documento";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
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
        client_id: id,
        content: noteContent.trim(),
        author_name: user?.full_name || user?.email || "Usuário",
        shared_with: client.shared_with || [],
      });
      await base44.functions.invoke('sendNoteEmail', {
        clientName: client.name,
        authorName: user?.full_name || user?.email || "Usuário",
        content: noteContent.trim(),
      }).catch((err) => console.error("Erro ao enviar e-mail de anotação:", err));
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
      <Link to="/intranet" className="text-primary font-semibold hover:text-primary/80">Voltar ao painel</Link>
    </div>
  );

  return (
    <div>
      <Link to="/intranet" className="inline-flex items-center gap-1.5 text-sm text-foreground/60 hover:text-primary mb-6 transition-colors">
        <ArrowLeft className="w-4 h-4" />
        Voltar ao painel
      </Link>

      {/* Client info */}
      <div className="bg-card rounded-xl border border-border p-6 mb-6">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div className="flex items-center gap-4">
            {/* Logo display */}
            {client.logo_url ? (
              <div className="w-20 h-20 rounded-lg border border-border bg-secondary/30 flex items-center justify-center overflow-hidden shrink-0">
                <img src={client.logo_url} alt="Logo" className="w-full h-full object-contain" />
              </div>
            ) : (
              <div className="w-20 h-20 rounded-lg border border-border bg-secondary/30 flex items-center justify-center shrink-0">
                <ImageIcon className="w-8 h-8 text-foreground/20" />
              </div>
            )}
            <div>
              <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// EMPRESA</div>
              <h1 className="text-2xl font-heading font-bold text-foreground">{client.name}</h1>
              {/* Logo upload — only gestor and admin */}
              {canEditCompany && (
                <label className="inline-flex items-center gap-1.5 mt-2 text-xs text-primary hover:text-primary/80 cursor-pointer transition-colors">
                  {uploadingLogo ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Enviando...</>
                  ) : (
                    <><Upload className="w-3.5 h-3.5" /> {client.logo_url ? "Trocar logo" : "Adicionar logo"}</>
                  )}
                  <input type="file" accept="image/*" onChange={handleLogoUpload} disabled={uploadingLogo} className="hidden" />
                </label>
              )}
            </div>
          </div>
          {canEditCompany && (
            <button
              onClick={() => setFormOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-border text-sm font-semibold text-foreground hover:border-primary hover:text-primary transition-colors"
            >
              <Pencil className="w-4 h-4" />
              Editar
            </button>
          )}
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="flex items-center gap-2 text-sm">
            <Building2 className="w-4 h-4 text-primary shrink-0" />
            <span className="text-foreground/60">Empresa:</span>
            <span className="font-medium text-foreground">{client.company || "—"}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Mail className="w-4 h-4 text-primary shrink-0" />
            <span className="text-foreground/60">E-mail:</span>
            <span className="font-medium text-foreground">{client.email || "—"}</span>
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
        </div>
        {client.observations && (
          <div className="mt-4 pt-4 border-t border-border">
            <div className="text-xs font-semibold text-foreground/60 mb-1">Observações</div>
            <p className="text-sm text-foreground/70 whitespace-pre-wrap">{client.observations}</p>
          </div>
        )}
      </div>

      {/* Support Tickets */}
      <SupportTicketsPanel
        client={client}
        refreshTrigger={ticketsRefresh}
        onOpenNewTicket={() => setTicketOpen(true)}
      />

      {/* Documents */}
      {can("documents.read") && (
      <div className="bg-card rounded-xl border border-border p-6">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// DOCUMENTOS</div>
        <h2 className="text-xl font-heading font-bold text-foreground mb-4">Arquivos &amp; Documentos</h2>

        {canDocsWrite && (
        <form onSubmit={handleUpload} className="border border-dashed border-border rounded-lg p-4 mb-6">
            <div className="grid sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Arquivo *</label>
                <input
                  type="file"
                  onChange={e => setFile(e.target.files[0])}
                  className="text-sm w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground/70 mb-1.5">Descrição</label>
                <input
                  type="text"
                  value={docDesc}
                  onChange={e => setDocDesc(e.target.value)}
                  placeholder="Descrição do documento (opcional)"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!file || uploading}
              className="liquid-fill relative inline-flex items-center gap-2 px-5 py-2 rounded-md bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              {uploading ? "Enviando..." : "Enviar Arquivo"}
            </button>
          </form>
        )}

        {documents.length === 0 ? (
          <div className="text-center py-10">
            <FileText className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
            <p className="text-sm text-foreground/50">Nenhum documento cadastrado.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {documents.map(doc => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 hover:border-primary/30 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-primary shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-foreground truncate">{doc.file_name}</div>
                    {doc.description && <div className="text-xs text-foreground/50 truncate">{doc.description}</div>}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                   <button
                     onClick={() => setViewingDoc(doc)}
                     className="p-2 rounded-md hover:bg-secondary transition-colors"
                     title="Visualizar"
                   >
                     <Eye className="w-4 h-4 text-foreground/50" />
                   </button>
                   <button
                      onClick={() => handleDownloadDoc(doc)}
                      className="p-2 rounded-md hover:bg-secondary transition-colors"
                      title="Baixar"
                    >
                      <Download className="w-4 h-4 text-foreground/50" />
                    </button>
                  {(canDocsWrite || doc.created_by_id === user?.id) && (
                    <button
                      onClick={() => handleDeleteDoc(doc.id)}
                      className="p-2 rounded-md hover:bg-destructive/10 transition-colors"
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Notes */}
      <div className="bg-card rounded-xl border border-border p-6 mt-6">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">// ANOTAÇÕES</div>
        <h2 className="text-xl font-heading font-bold text-foreground mb-4">Anotações da Empresa</h2>

        <form onSubmit={handleAddNote} className="mb-6">
          <textarea
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            rows={3}
            placeholder="Escreva uma anotação..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors resize-none mb-2"
          />
          <button
            type="submit"
            disabled={!noteContent.trim() || savingNote}
            className="liquid-fill relative inline-flex items-center gap-2 px-5 py-2 rounded-md bg-primary text-white font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {savingNote ? "Salvando..." : "Adicionar Anotação"}
          </button>
        </form>

        {notes.length === 0 ? (
          <div className="text-center py-10">
            <StickyNote className="w-10 h-10 text-foreground/20 mx-auto mb-2" />
            <p className="text-sm text-foreground/50">Nenhuma anotação registrada.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notes.map((note) => (
              <div key={note.id} className="rounded-lg border border-border p-4 bg-secondary/20">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <StickyNote className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm text-foreground whitespace-pre-wrap">{note.content}</p>
                      <div className="text-xs text-foreground/40 mt-2">
                        Por {note.author_name || note.created_by || "Usuário"} · {new Date(note.created_date).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                      </div>
                    </div>
                  </div>
                  {(isAdmin || note.created_by_id === user?.id) && (
                    <button
                      onClick={() => handleDeleteNote(note.id)}
                      className="p-1.5 rounded-md hover:bg-destructive/10 transition-colors shrink-0"
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ClientForm client={client} open={formOpen} onOpenChange={setFormOpen} onSaved={loadData} />

      {viewingDoc && (
        <DocumentViewer doc={viewingDoc} onClose={() => setViewingDoc(null)} />
      )}

      <SupportTicketForm
        client={client}
        open={ticketOpen}
        onOpenChange={setTicketOpen}
        onTicketCreated={() => setTicketsRefresh((t) => t + 1)}
      />
    </div>
  );
}