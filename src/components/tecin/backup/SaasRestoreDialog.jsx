import React, { useState, useEffect, useRef, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { Download, HardDriveDownload, Loader2, Search } from "lucide-react";

function formatBytes(b) {
  if (!b || b <= 0) return "0 B";
  if (b >= 1024 * 1024 * 1024) return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
  if (b >= 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024).toFixed(1)} KB`;
}

// Restauração de backups SaaS: navega pelas cópias por data no bucket,
// busca arquivos e baixa o arquivo original (descriptografado) localmente
export default function SaasRestoreDialog({ source, onClose }) {
  const [dates, setDates] = useState(null);
  const [date, setDate] = useState("");
  const [files, setFiles] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const firstSearch = useRef(true);
  const { toast } = useToast();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const resp = await base44.functions.invoke("restoreSaaSBackup", { source_id: source.id, action: "dates" });
        if (!alive) return;
        const d = resp.data?.dates || [];
        setDates(d);
        if (d.length > 0) setDate(d[0]);
      } catch (_e) {
        if (alive) setDates([]);
      }
    })();
    return () => { alive = false; };
  }, [source.id]);

  const loadFiles = useCallback(async (d, s) => {
    setLoading(true);
    try {
      const resp = await base44.functions.invoke("restoreSaaSBackup", {
        source_id: source.id, action: "files", date: d, search: s
      });
      setFiles(resp.data || { total: 0, files: [] });
    } catch (_e) {
      setFiles({ total: 0, files: [] });
    } finally {
      setLoading(false);
    }
  }, [source.id]);

  useEffect(() => {
    if (date) loadFiles(date, "");
  }, [date, loadFiles]);

  // Busca com atraso: cada teclado dispara uma nova listagem no bucket
  useEffect(() => {
    if (firstSearch.current) { firstSearch.current = false; return; }
    if (!date) return;
    const t = setTimeout(() => loadFiles(date, search), 400);
    return () => clearTimeout(t);
  }, [search, date, loadFiles]);

  const handleDownload = async (file) => {
    setDownloading(file.key);
    try {
      const resp = await base44.functions.invoke("restoreSaaSBackup", {
        source_id: source.id, action: "download", object_key: file.key
      });
      const d = resp.data;
      if (!d?.success) {
        toast({ title: "Erro no restore", description: d?.error || "Falha ao restaurar", variant: "destructive" });
        return;
      }
      // Download via blob (arquivo descriptografado pronto para uso)
      const byteStr = atob(d.content_base64);
      const bytes = new Uint8Array(byteStr.length);
      for (let i = 0; i < byteStr.length; i++) bytes[i] = byteStr.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes]));
      const a = document.createElement("a");
      a.href = url;
      a.download = d.file_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({ title: "Arquivo restaurado", description: `${d.file_name} baixado do backup` });
    } catch (e) {
      toast({ title: "Erro no restore", description: e.message, variant: "destructive" });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <HardDriveDownload className="w-4 h-4 text-primary" /> Restaurar backup — {source.display_name}
          </DialogTitle>
          <DialogDescription>
            Escolha a data da cópia e baixe os arquivos originais (descriptografados).{" "}
            {source.provider === "exchange_mail" && "Arquivos .eml podem ser abertos no Outlook."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-foreground/40" />
              <Input
                className="h-8 pl-8 text-xs"
                placeholder="Buscar arquivo pelo nome…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Data da cópia"
            >
              {(dates || []).map(d => <option key={d} value={d}>Cópia de {d.split("-").reverse().join("/")}</option>)}
            </select>
          </div>
          {dates === null && <p className="text-xs text-foreground/50">Carregando cópias disponíveis…</p>}
          {dates?.length === 0 && <p className="text-xs text-foreground/50">Nenhuma cópia encontrada no bucket. Execute um backup primeiro.</p>}
        </div>

        <div className="flex-1 overflow-y-auto border rounded-md min-h-[200px]">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-foreground/50">
              <Loader2 className="w-4 h-4 animate-spin" /> Listando arquivos do bucket…
            </div>
          )}
          {!loading && files && files.files.length === 0 && (
            <p className="py-8 text-center text-xs text-foreground/50">
              {files.total === 0 ? "Nenhum arquivo nesta cópia" : "Nenhum arquivo corresponde à busca"}
            </p>
          )}
          {!loading && files?.files.map(f => (
            <div key={f.key} className="flex items-center gap-2 px-3 py-2 border-b last:border-0 text-xs hover:bg-secondary/40">
              <span className="flex-1 truncate text-foreground/80" title={f.name}>{f.name}</span>
              <span className="text-foreground/40 shrink-0">{formatBytes(f.size)}</span>
              <Button
                size="sm" variant="outline" className="h-7 text-xs shrink-0"
                disabled={downloading === f.key}
                onClick={() => handleDownload(f)}
              >
                {downloading === f.key ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Download className="w-3 h-3 mr-1" />}
                {downloading === f.key ? "Baixando…" : "Baixar"}
              </Button>
            </div>
          ))}
        </div>

        {files?.total > 0 && (
          <p className="text-[11px] text-foreground/40">
            {files.total} arquivo(s) na cópia{files.truncated ? ` — exibindo os primeiros ${files.files.length}, refine a busca` : ""}. Arquivos acima de 25 MB não são restauráveis pelo painel.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}