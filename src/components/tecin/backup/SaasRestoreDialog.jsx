import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { HardDriveDownload, KeyRound, Loader2, Lock } from "lucide-react";
import { downloadBackupFile, safeRestoreSegments } from "./restoreDownload";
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
  const [fileError, setFileError] = useState("");
  const [truncated, setTruncated] = useState(false);
  const [restoring, setRestoring] = useState(false);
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
      // Abrir a restauração é somente leitura. Metadados históricos não são regravados.
      setDates(d);
      if (d.length > 0) setDate(d[0].date); else setFiles([]);
      setAuthed(true);
    } catch (e) {
      setAuthError(e.message);
      setFileError(e.message);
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
    setFileError("");
    setTruncated(false);
    (async () => {
      try {
        const resp = await base44.functions.invoke("restoreSaaSBackup", {
          source_id: source.id, action: "files", copy_id: date, password
        });
        if (!alive) return;
        if (!resp.data?.success) throw new Error(resp.data?.error || "Falha ao listar arquivos");
        setFiles(resp.data.files || []);
        setTruncated(!!resp.data.truncated);
      } catch (e) {
        if (alive) { setFiles([]); setFileError(e.message); }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [authed, date, password, source.id]);

  const handleConfirm = (selFiles) => {
    setRestoreList(selFiles);
    setProgress({ done: 0, total: selFiles.length, current: null, errors: [], finished: false });
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    const errors = [];
    let targetRoot = null;
    try {
      if (typeof window.showDirectoryPicker === "function") {
        const directory = await window.showDirectoryPicker({mode:"readwrite"});
        targetRoot = await directory.getDirectoryHandle("TECIN-restore-"+new Date().toISOString().replace(/[:.]/g,"-")+"-"+crypto.randomUUID().slice(0,8),{create:true});
      }
      const usedPaths = new Set();
      for (let i = 0; i < restoreList.length; i++) {
        const f = restoreList[i];
        setProgress(p => ({ ...p, done:i,current:stripStorageSuffix(f.name) }));
        try {
          let handle;
          if (targetRoot) {
            const segments = safeRestoreSegments(f.key,`saas/${source.provider}/${source.tenant_id}/${date}/`);
            const path = segments.join("/").toLowerCase();
            if (usedPaths.has(path)) throw new Error("Nome duplicado após adaptação ao sistema de arquivos");
            usedPaths.add(path);
            let directory = targetRoot;
            for (const segment of segments.slice(0,-1)) directory = await directory.getDirectoryHandle(segment,{create:true});
            handle = await directory.getFileHandle(segments.at(-1),{create:true});
          }
          await downloadBackupFile({
            invoke:body=>base44.functions.invoke("restoreSaaSBackup",body),
            sourceId:source.id,password,file:f,handle,
            onProgress:(done,total)=>setProgress(p=>({...p,current:`${stripStorageSuffix(f.name)} • ${formatBytes(done)} / ${formatBytes(total)}`}))
          });
        } catch (e) {
          errors.push(`${stripStorageSuffix(f.name)}: ${e.message}`);
        }
      }
      setProgress({done:restoreList.length,total:restoreList.length,current:null,errors,finished:true});
      if (!errors.length) toast({title:"Restauração concluída",description:`${restoreList.length} arquivo(s) salvo(s)`});
    } catch (e) {
      if (e.name !== "AbortError") toast({title:"Restauração não iniciada",description:e.message,variant:"destructive"});
    } finally { setRestoring(false); }
  };

  const backToBrowser = () => { setRestoreList(null); setProgress(null); };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !restoring) onClose(); }}>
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
                  <option key={c.id || c.date} value={c.id || c.date}>
                    {c.snapshot && c.created_at
                      ? new Date(c.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
                      : `${c.date.split("-").reverse().join("/")}${c.last_started_at
                        ? ` ${new Date(c.last_started_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                        : ""}`}
                  </option>
                ))}
              </select>
              {files?.length > 0 && <span>• {files.length} arquivo(s) no backup</span>}
            </div>
            {truncated && <p role="status" className="text-sm text-amber-600">A listagem atingiu o limite de 20.000 itens. Ela não representa a cópia completa.</p>}
            {fileError ? <p role="alert" className="text-sm text-destructive">{fileError}</p> : loading || files === null ? (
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
                No Chrome/Edge, escolha uma pasta: os arquivos serão gravados em uma nova subpasta, em blocos, preservando a estrutura. Em outros navegadores, o download em memória fica limitado a 64 MB por arquivo.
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
                  disabled={restoring}
                  onClick={handleRestore}
                >
                  {restoring ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
                  {restoring ? "Restaurando…" : `Restaurar ${restoreList.length} arquivo(s)`}
                </Button>
              </>
            ) : (
              <>
                <div className={`flex items-center gap-2 text-sm font-medium ${progress.errors.length ? "text-destructive" : "text-green-700"}`}>
                  <HardDriveDownload className="w-4 h-4" />
                  {progress.errors.length ? "Restauração com falhas" : "Restauração concluída"} — {progress.total - progress.errors.length} de {progress.total} arquivo(s)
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
              <Button size="sm" variant="ghost" className="h-8 text-xs" disabled={restoring} onClick={backToBrowser}>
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