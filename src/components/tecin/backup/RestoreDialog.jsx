import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RotateCcw, Loader, Archive, Files } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function RestoreDialog({ open, onOpenChange, backup, job, backups = [], onDataChange }) {
  const { toast } = useToast();
  const versions = useMemo(() => backups.length ? backups : (backup ? [backup] : []), [backups, backup]);
  const [selectedId, setSelectedId] = useState("");
  const [mode, setMode] = useState("full");
  const [selectedFiles, setSelectedFiles] = useState("");
  const [restorePath, setRestorePath] = useState("C:\\RestoredBackup");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) setSelectedId(versions[0]?.id || "");
  }, [open, versions]);

  const selectedBackup = versions.find(item => item.id === selectedId) || versions[0];
  const close = value => {
    onOpenChange(value);
    if (!value) { setSelectedFiles(""); setMode("full"); setRestorePath("C:\\RestoredBackup"); }
  };

  const handleRestore = async () => {
    if (!selectedBackup) return;
    const fileList = mode === "selected" ? selectedFiles.split("\n").map(value => value.trim()).filter(Boolean) : [];
    if (mode === "selected" && fileList.length === 0) {
      toast({ title: "Informe os arquivos ou pastas", description: "Adicione ao menos um caminho relativo ou escolha a restauração completa.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const response = await base44.functions.invoke("dispatchRestore", {
        history_id: selectedBackup.id,
        restore_selected_files: fileList,
        restore_path: restorePath.trim() || "C:\\RestoredBackup",
      });
      if (!response.data?.success) throw new Error(response.data?.error || "Falha ao iniciar a restauração");
      toast({
        title: "Restauração iniciada",
        description: `${fileList.length ? `${fileList.length} seleção(ões)` : "Cópia completa"} será restaurada em ${restorePath.trim() || "C:\\RestoredBackup"}.`,
      });
      close(false);
      onDataChange?.();
    } catch (error) {
      toast({ title: "Erro ao restaurar", description: error.response?.data?.error || error.message, variant: "destructive" });
    } finally { setLoading(false); }
  };

  const formatSize = mb => !mb ? "0 MB" : mb < 1024 ? `${Number(mb).toFixed(0)} MB` : `${(Number(mb) / 1024).toFixed(1)} GB`;
  const formatDate = value => value ? new Date(value).toLocaleString("pt-BR") : "—";
  if (!open && !backup && !job) return null;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><RotateCcw className="w-5 h-5 text-primary" /> Restaurar backup — {job?.job_name || backup?.job_name || "Job local"}</DialogTitle>
        </DialogHeader>
        {versions.length === 0 ? (
          <div className="rounded-lg border border-border p-8 text-center text-sm text-foreground/50">Nenhuma cópia concluída está disponível para restauração.</div>
        ) : (
          <div className="space-y-4">
            <div>
              <Label htmlFor="restore-version">Cópia de</Label>
              <select id="restore-version" value={selectedBackup?.id || ""} onChange={event => setSelectedId(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                {versions.map(item => <option key={item.id} value={item.id}>{formatDate(item.started_at)} • {item.files_backed_up || 0} arquivo(s) • {formatSize(item.size_mb)}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setMode("full")} className={`rounded-lg border p-3 text-left transition-colors ${mode === "full" ? "border-primary bg-primary/5" : "border-border hover:bg-secondary/40"}`}>
                <Archive className="w-4 h-4 text-primary mb-1" /><p className="text-sm font-medium">Restauração completa</p><p className="text-xs text-foreground/50">Recupera todos os arquivos desta versão.</p>
              </button>
              <button type="button" onClick={() => setMode("selected")} className={`rounded-lg border p-3 text-left transition-colors ${mode === "selected" ? "border-primary bg-primary/5" : "border-border hover:bg-secondary/40"}`}>
                <Files className="w-4 h-4 text-primary mb-1" /><p className="text-sm font-medium">Arquivos ou pastas</p><p className="text-xs text-foreground/50">Recupera somente os caminhos informados.</p>
              </button>
            </div>
            {mode === "selected" && (
              <div>
                <Label htmlFor="restore-files">Caminhos relativos</Label>
                <textarea id="restore-files" className="mt-1 min-h-[110px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono" value={selectedFiles} onChange={event => setSelectedFiles(event.target.value)} placeholder={"PH\\Documents\\relatorio.pdf\nPH\\Projects\\*"} />
                <p className="mt-1 text-xs text-foreground/45">Um caminho por linha. Use * para incluir o conteúdo de uma pasta.</p>
              </div>
            )}
            <div>
              <Label htmlFor="restore-path">Destino na máquina</Label>
              <input id="restore-path" value={restorePath} onChange={event => setRestorePath(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm font-mono" placeholder="C:\\RestoredBackup" />
              <p className="mt-1 text-xs text-foreground/45">A restauração usa uma pasta separada para não sobrescrever os arquivos atuais.</p>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>Fechar</Button>
          <Button onClick={handleRestore} disabled={loading || !selectedBackup}>{loading ? <><Loader className="w-4 h-4 mr-1 animate-spin" /> Iniciando...</> : <><RotateCcw className="w-4 h-4 mr-1" /> Restaurar</>}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

