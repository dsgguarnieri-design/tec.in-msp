import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { HardDriveDownload, KeyRound, Loader2, Lock } from "lucide-react";
import SaasRestoreBrowser, { stripStorageSuffix, formatBytes } from "./SaasRestoreBrowser";

// Restauracao de backups SaaS em etapas: (1) senha de descriptografia abre o
// restore, (2) navegacao pela estrutura de pastas identica ao backup com
// selecao por checkbox, (3) download dos arquivos originais selecionados
export default function SaasRestoreDialog({ source, onClose }) {
  const needsPassword = !!source.encryption_enabled;
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(!needsPassword);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [dates, setDates] = useState(null);
  const [date, setDate] = useState("");
  const [files, setFiles] = useState(null);
  const [loading, setLoading] = useState(false);
  const [restoreList, setRestoreList] = useState(null); // selecao confirmada
  const [progress, setProgress] = useState(null); // { done, total, current, errors, finished }
  const { toast } = useToast();

  const handleAuth = async () => {
    setAuthBusy(true);
    setAuthError("");
    try {
      const resp = await base44.functions.invoke("restoreSaaSBackup", {
        source_id: source.id, action: "dates", password
      });
      if (!resp.data?.success) throw new Error(resp.data?.error || "Falha ao validar senha");
      const d = resp.data.dates || [];
      // Retroativo das datas originais dos arquivos no manifesto (uma vez por abertura)
      await base44.functions.invoke("restoreSaaSBackup", {
        source_id: source.id, action: "backfill", password
      }).catch(() => {});
      setDates(d);
      if (d.length > 0) setDate(d[0].date);
      setAuthed(true);
    } catch (e) {
      setAuthError(e.message);
    } finally {
      setAuthBusy(false);
    }
  };

  // Sem criptografia nao ha senha: carrega as datas diretamente
  useEffect(() => {
    if (authed && !needsPassword && dates === null) handleAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, needsPassword]);

  // Carrega a estrutura completa da copia selecionada
  useEffect(() => {
    if (!authed || !date) return;
    let alive = true;
    setLoading(true);
    setFiles(null);
    (async () => {
      try {
        const resp = await base44.functions.invoke("restoreSaaSBackup", {
          source_id: source.id, action: "files", date, password
        });
        if (!alive) return;
        setFiles(resp.data?.files || []);
      } catch (_e) {
        if (alive) setFiles([]);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [authed, date, password, source.id]);

  const saveBlob = (data) => {
    const byteStr = atob(data.content_base64);
    const bytes = new Uint8Array(byteStr.length);
    for (let i = 0; i < byteStr.length; i++) bytes[i] = byteStr.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes]));
    const a = document.createElement("a");
    a.href = url;
    a.download = data.file_name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleConfirm = (selFiles) => {
    setRestoreList(selFiles);
    setProgress({ done: 0, total: selFiles.length, current: null, errors: [], finished: false });
  };

  const handleRestore = async () => {
    const errors = [];
    for (let i = 0; i < restoreList.length; i++) {
      const f = restoreList[i];
      setProgress(p => ({ ...p, done: i, current: stripStorageSuffix(f.name) }));
      try {
        const resp = await base44.functions.invoke("restoreSaaSBackup", {
          source_id: source.id, action: "download", object_key: f.key, password
        });
        if (!resp.data?.success) throw new Error(resp.data?.error || "Falha ao restaurar");
        saveBlob(resp.data);
      } catch (e) {
        errors.push(`${stripStorageSuffix(f.name)}: ${e.message}`);
      }
      // pequeno intervalo: navegadores bloqueiam downloads em rajada
      await new Promise(r => setTimeout(r, 300));
    }
    setProgress({ done: restoreList.length, total: restoreList.length, current: null, errors, finished: true });
    if (errors.length === 0) {
      toast({ title: "Restauração concluída", description: `${restoreList.length} arquivo(s) restaurado(s) do backup` });
    }
  };

  const backToBrowser = () => { setRestoreList(null); setProgress(null); };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <HardDriveDownload className="w-4 h-4 text-primary" /> Restaurar backup — {source.display_name}
          </DialogTitle>
          {!authed && (
            <DialogDescription>
              Esta cópia é protegida com criptografia AES-256. Digite a senha de descriptografia para abrir a restauração.
            </DialogDescription>
          )}
          {authed && !restoreList && (
            <DialogDescription>
              Navegue pela mesma estrutura de pastas do backup, selecione o que deseja restaurar e avance.
            </DialogDescription>
          )}
        </DialogHeader>

        {/* Etapa 1: senha de descriptografia */}
        {!authed && (
          <div className="flex flex-col items-center gap-3 py-6">
            <div className="w-11 h-11 rounded-full bg-secondary flex items-center justify-center">
              <Lock className="w-5 h-5 text-primary" />
            </div>
            <div className="flex gap-2 w-full max-w-sm">
              <div className="relative flex-1">
                <KeyRound className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-foreground/40" />
                <Input
                  type="password"
                  autoFocus
                  className="h-9 pl-8 text-sm"
                  placeholder="Senha de descriptografia"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setAuthError(""); }}
                  onKeyDown={(e) => { if (e.key === "Enter" && password) handleAuth(); }}
                />
              </div>
              <Button className="h-9" disabled={authBusy || !password} onClick={handleAuth}>
                {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : "Abrir restauração"}
              </Button>
            </div>
            {authError && <p className="text-xs text-red-600">{authError}</p>}
          </div>
        )}

        {/* Etapa 2: navegador de pastas + selecao */}
        {authed && !restoreList && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-xs text-foreground/60">
              <span className="font-medium">Cópia de</span>
              <select
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="Data da cópia"
              >
                {(dates || []).map(c => (
                  <option key={c.date} value={c.date}>
                    {c.date.split("-").reverse().join("/")}
                    {c.last_started_at
                      ? ` ${new Date(c.last_started_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                      : ""}
                  </option>
                ))}
              </select>
              {files?.length > 0 && <span>• {files.length} arquivo(s) no backup</span>}
            </div>
            {loading || files === null ? (
              <div className="flex items-center justify-center gap-2 py-16 text-xs text-foreground/50">
                <Loader2 className="w-4 h-4 animate-spin" /> Carregando estrutura de pastas da cópia…
              </div>
            ) : files.length === 0 ? (
              <p className="py-12 text-center text-xs text-foreground/50">
                Nenhum arquivo nesta cópia. Execute um backup primeiro.
              </p>
            ) : (
              <SaasRestoreBrowser
                files={files}
                rootPrefix={`saas/${source.provider}/${source.tenant_id}/${date}/`}
                onConfirm={handleConfirm}
              />
            )}
          </div>
        )}

        {/* Etapa 3: confirmar e restaurar */}
        {authed && restoreList && (
          <div className="flex flex-col gap-3">
            <div className="border rounded-md p-4 bg-secondary/30">
              <p className="text-sm font-medium text-foreground">
                {restoreList.length} arquivo(s) selecionado(s) • {formatBytes(restoreList.reduce((a, f) => a + (f.size || 0), 0))}
              </p>
              <p className="text-xs text-foreground/50 mt-0.5">
                Os arquivos originais (descriptografados) serão baixados para o seu computador, um a um.
              </p>
            </div>

            {!progress.finished ? (
              <>
                <div className="flex items-center justify-between text-xs text-foreground/60 mb-1">
                  <span className="font-medium text-foreground">Restauração em andamento</span>
                  <span>{progress.done} de {progress.total}{progress.current ? ` • ${progress.current}` : ""}</span>
                </div>
                <div className="h-2 rounded-full bg-secondary overflow-hidden" role="progressbar" aria-valuenow={progress.done} aria-valuemin={0} aria-valuemax={progress.total}>
                  <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                </div>
                {progress.current && (
                  <p className="text-xs text-foreground/50 truncate">Baixando: {progress.current}</p>
                )}
                <Button
                  size="sm"
                  className="h-9 text-sm self-start"
                  disabled={progress.done > 0}
                  onClick={handleRestore}
                >
                  {progress.done > 0 ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
                  {progress.done > 0 ? "Restaurando…" : `Restaurar ${restoreList.length} arquivo(s)`}
                </Button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-sm font-medium text-green-700">
                  <HardDriveDownload className="w-4 h-4" />
                  Restauração concluída — {progress.total - progress.errors.length} de {progress.total} arquivo(s)
                </div>
                {progress.errors.length > 0 && (
                  <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-md p-2 space-y-1">
                    {progress.errors.slice(0, 5).map((e, i) => <p key={i} className="break-all">{e}</p>)}
                    {progress.errors.length > 5 && <p>… e mais {progress.errors.length - 5}</p>}
                  </div>
                )}
              </>
            )}

            <div className="flex justify-between">
              <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={!progress.finished && progress.done > 0} onClick={backToBrowser}>
                Voltar
              </Button>
              {progress.finished && (
                <Button size="sm" className="h-8 text-xs" onClick={onClose}>Concluir</Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}