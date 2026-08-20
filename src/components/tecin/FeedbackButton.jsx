import React, { useState } from "react";
import { createPortal } from "react-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { MessageSquare, X, Loader2, Send } from "lucide-react";
import { useDialogAccessibility } from "@/hooks/useDialogAccessibility";

export default function FeedbackButton({ variant = "menu", open: controlledOpen, onOpenChange, hideTrigger = false }) {
  const { user } = useAuth();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const closeDialog = () => !sending && setOpen(false);
  const dialogRef = useDialogAccessibility(open, closeDialog);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      const res = await base44.functions.invoke("sendFeedbackEmail", { message: message.trim() });
      if (res.data?.error) throw new Error(res.data.error);
      toast({ title: "Feedback enviado!", description: "Obrigado pela sua contribuição." });
      setMessage("");
      setOpen(false);
    } catch (err) {
      toast({ title: "Erro ao enviar feedback", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const triggerClass = variant === "header"
    ? "flex items-center gap-1.5 text-sm text-foreground/70 hover:text-primary transition-colors"
    : variant === "dropdown"
      ? "w-full flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-foreground outline-none hover:bg-accent hover:text-accent-foreground transition-colors text-left cursor-pointer"
      : "w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors text-left";

  return (
    <>
      {!hideTrigger && (
        <button onClick={() => setOpen(true)} className={triggerClass}>
          <MessageSquare className={variant === "header" ? "w-4 h-4" : variant === "dropdown" ? "w-4 h-4 mr-2" : "w-4 h-4 text-foreground/60"} />
          <span className={variant === "header" ? "hidden sm:inline" : "text-sm text-foreground"}>
            Feedback
          </span>
        </button>
      )}

      {open && createPortal((
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 backdrop-blur-sm px-4" onClick={() => !sending && setOpen(false)}>
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="feedback-title" tabIndex={-1} className="w-full max-w-md bg-card rounded-2xl border border-border shadow-xl flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-primary" />
                <h3 id="feedback-title" className="text-lg font-heading font-bold text-foreground">Feedback do Sistema</h3>
              </div>
              <button onClick={closeDialog} aria-label="Fechar feedback" className="p-2 rounded-md hover:bg-secondary transition-colors shrink-0">
                <X className="w-5 h-5 text-foreground/50" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <p className="text-xs text-foreground/60">
                Reporte problemas ou sugira melhorias. Sua mensagem será enviada diretamente para a equipe TEC.IN.
              </p>
              <div>
                <label htmlFor="feedback-message" className="block text-xs font-semibold text-foreground/70 mb-1.5">Mensagem</label>
                <textarea
                  id="feedback-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={5}
                  autoFocus
                  placeholder="Descreva o problema ou sugestão..."
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors resize-none"
                  disabled={sending}
                />
              </div>
              <div className="text-xs text-foreground/50">
                Enviado por: <strong>{user?.full_name || user?.email}</strong>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  disabled={sending}
                  className="px-4 py-2 rounded-md border border-border text-sm text-foreground/70 hover:bg-secondary transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!message.trim() || sending}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Enviar
                </button>
              </div>
            </form>
          </div>
        </div>
      ), document.body)}
    </>
  );
}
