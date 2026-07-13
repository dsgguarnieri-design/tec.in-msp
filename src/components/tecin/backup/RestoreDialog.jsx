import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RotateCcw, Loader } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function RestoreDialog({ open, onOpenChange, backup, onDataChange }) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState("");

  if (!backup) return null;

  const handleRestore = async () => {
    setLoading(true);
    try {
      const fileList = selectedFiles
        .split("\n")
        .map(s => s.trim())
        .filter(Boolean);

      const res = await base44.functions.invoke("dispatchRestore", {
        history_id: backup.id,
        restore_selected_files: fileList,
      });
      const result = res.data;
      if (result.success) {
        toast({
          title: "Restore iniciado",
          description: fileList.length > 0
            ? `Restore granular: ${fileList.length} arquivo(s). Os arquivos serão restaurados em C:\\RestoredBackup.`
            : "Restore completo iniciado. Os arquivos serão restaurados em C:\\RestoredBackup.",
        });
        onOpenChange(false);
        setSelectedFiles("");
        if (onDataChange) onDataChange();
      } else {
        toast({ title: "Erro", description: result.error || "Falha ao iniciar restore", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setSelectedFiles(""); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-primary" />
            Restaurar Backup
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="bg-secondary/50 rounded-lg p-3 text-sm space-y-1">
            <div className="flex justify-between">
              <span className="text-foreground/50">Job:</span>
              <span className="font-medium text-foreground">{backup.job_name || "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-foreground/50">Data:</span>
              <span className="text-foreground">
                {backup.started_at ? new Date(backup.started_at).toLocaleString("pt-BR") : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-foreground/50">Tamanho:</span>
              <span className="text-foreground">
                {backup.size_mb ? `${backup.size_mb.toFixed(0)} MB` : "—"}
              </span>
            </div>
          </div>

          <div>
            <Label>Arquivos específicos (opcional)</Label>
            <textarea
              className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm mt-1"
              value={selectedFiles}
              onChange={e => setSelectedFiles(e.target.value)}
              placeholder={"Documents\\relatorio.pdf\nProjects\\Sistema\\\nDeixe vazio para restaurar tudo"}
            />
            <p className="text-xs text-foreground/40 mt-1">
              Digite os caminhos relativos dos arquivos ou pastas que deseja restaurar.
              Um caminho por linha. Use \ para separar diretórios.
            </p>
          </div>

          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-xs text-yellow-800">
            ⚠️ Os arquivos serão restaurados em <code className="font-mono">C:\RestoredBackup</code> na máquina remota.
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleRestore} disabled={loading}>
            {loading ? <><Loader className="w-4 h-4 mr-1 animate-spin" /> Iniciando...</> : <><RotateCcw className="w-4 h-4 mr-1" /> Restaurar</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}