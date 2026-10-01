import React, { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Play, Square, ShieldCheck, Bug, Pencil, Trash2, Loader2, ChevronDown, CircleAlert, CloudUpload, HardDriveDownload } from "lucide-react";
import SaasTaskManager from "./SaasTaskManager";
import SaasRestoreDialog from "./SaasRestoreDialog";

const STATUS_STYLES = {
  connected: "bg-green-100 text-green-700",
  error: "bg-red-100 text-red-700",
  disconnected: "bg-gray-100 text-gray-500",
};

const BACKUP_STATUS_STYLES = {
  success: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-700",
  partial: "bg-amber-100 text-amber-800",
  running: "bg-blue-100 text-blue-700 animate-pulse",
  cancelling: "bg-amber-100 text-amber-800 animate-pulse",
  cancelled: "bg-gray-100 text-gray-700",
  never: "bg-gray-100 text-gray-500",
};

const BACKUP_STATUS_LABEL = { partial: "com pendências", success: "concluído", failed: "falhou", running: "executando", cancelling: "cancelando", cancelled: "cancelado", never: "nunca" };

function formatSize(mb) {
  if (!mb || mb <= 0) return "0 MB";
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(1)} MB`;
}

export default function SaasSourceCard({
  source, cfg, clientName, storageName, tasks, transfers = [], runProgress = null, onTaskChanged,
  onBackup, onCancel, onVerify, onScan, onEdit, onDelete, busy,
}) {
  const [expanded, setExpanded] = useState(false);
  const [showRestore, setShowRestore] = useState(false);
  const Icon = cfg.icon;
  const escopo = ["onedrive", "sharepoint"].includes(source.provider)
    ? (Array.isArray(source.folder_selection) && source.folder_selection.length > 0
        ? (() => {
            const sel = source.folder_selection;
            const whole = sel.filter(s => s.folder_id === "root").length;
            const files = sel.filter(s => String(s.folder_id || "").startsWith("file:")).length;
            const folders = sel.length - whole - files;
            const parts = [];
            if (whole) parts.push(source.provider === "sharepoint" ? `${whole} biblioteca(s) inteira(s)` : `${whole} usuário(s) inteiro(s)`);
            if (folders) parts.push(`${folders} pasta(s)`);
            if (files) parts.push(`${files} arquivo(s)`);
            return parts.join(", ");
          })()
        : (source.provider === "sharepoint" ? "todos os sites e bibliotecas" : "todas as pastas"))
    : source.provider === "exchange_mail"
      ? (Array.isArray(source.mailbox_selection) && source.mailbox_selection.length > 0
          ? `${source.mailbox_selection.length} caixa(s) de e-mail específica(s)`
          : "todas as contas de e-mail")
      : null;
  const cancelRequestedAt = new Date(source.cancel_requested_at || 0).getTime();
  const cancelConfirmedAt = new Date(source.cancel_confirmed_at || 0).getTime();
  const cancellationPending = cancelRequestedAt > 0 && cancelConfirmedAt < cancelRequestedAt &&
    Date.now() - cancelRequestedAt < 6 * 60 * 1000;
  const isDeleting = busy.deleting || source.deletion_status === "deleting";
  // Com transferencias grandes pendentes, o backup esta em andamento — nunca "concluído"
  const backupStatus = cancellationPending ? "cancelling" : (transfers.length > 0 || runProgress ? "running" : source.last_backup_status);
  // Progresso geral: a barra geral permanece enquanto houver execucao ativa OU
  // transferencia grande pendente — apos a pausa por limite de tempo so os
  // registros de transferencia carregam o progresso, a barra nao pode sumir
  const transfersTotalBytes = transfers.reduce((acc, t) => acc + (t.total_bytes || 0), 0);
  // Bytes dos arquivos grandes vem do registro de transferencia (multipart),
  // nao do size_mb da execucao: soma os dois para a barra geral nao travar em 0%
  const transfersDoneBytes = transfers.reduce((acc, t) => acc + Math.min(t.next_offset || 0, t.total_bytes || 0), 0);
  const runTotalBytes = (runProgress?.total_bytes || 0) > 0 ? runProgress.total_bytes : transfersTotalBytes;
  const runDoneBytes = (runProgress?.size_mb || 0) * 1048576 + transfersDoneBytes;
  const stage = runProgress?.backup_progress || {};
  const phase = stage.phase || (transfers.length ? "copying" : runProgress ? "analyzing" : "waiting");
  const phaseLabels = {analyzing:"Analisando alterações", copying:"Copiando arquivos", finalizing:"Finalizando versão", waiting:"Aguardando retomada/atualização"};
  const showRunProgress = !!runProgress || transfers.length > 0 || source.last_backup_status === "running";
  const isRunning = showRunProgress || source.last_backup_status === "running";
  const progressPct = phase === "copying" && runTotalBytes > 0 ? Math.min(100, Math.round((runDoneBytes / runTotalBytes) * 100)) : null;
  const progressLabel = progressPct !== null
    ? `${progressPct}% • ${formatSize(runDoneBytes / 1048576)} de ${formatSize(runTotalBytes / 1048576)}`
    : `${runProgress?.files_backed_up ? `${runProgress.files_backed_up} itens • ` : ""}${formatSize(runDoneBytes / 1048576)} copiados`;

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        className="w-full text-left p-4 pb-2 flex items-center gap-3 hover:bg-secondary/40 transition-colors"
        onClick={() => setExpanded(e => !e)}
        aria-expanded={expanded}
      >
        <div className="w-9 h-9 rounded-lg bg-secondary flex items-center justify-center shrink-0">
          <Icon className={`w-5 h-5 ${cfg.color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm text-foreground truncate">{source.display_name || cfg.label}</p>
          <p className="text-xs text-foreground/50 truncate">{clientName} • {cfg.label}</p>
        </div>
        <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium shrink-0 ${STATUS_STYLES[source.status] || ""}`}>
          {source.status === "connected" ? "conectado" : source.status}
        </span>
        <ChevronDown className={`w-4 h-4 text-foreground/40 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>

      <div className="px-4 pb-3 flex items-center gap-2 text-xs text-foreground/50 flex-wrap">
        <span className={`px-1.5 py-0.5 rounded font-medium ${BACKUP_STATUS_STYLES[backupStatus] || "bg-gray-100 text-gray-500"}`}>
          {BACKUP_STATUS_LABEL[backupStatus] || backupStatus}
        </span>
        {source.last_backup_at && <span>{new Date(source.last_backup_at).toLocaleString("pt-BR")}</span>}
        {source.items_backed_up > 0 && (
          <span>• {source.items_backed_up} itens • {formatSize(source.storage_used_mb)}</span>
        )}
        {tasks.length > 0 && (
          <span className="text-primary font-medium">• {tasks.length} rotina{tasks.length > 1 ? "s" : ""}</span>
        )}
      </div>

      {showRunProgress && (
        <div className="px-4 pb-3">
          <div className="flex items-center justify-between text-[11px] text-foreground/60 mb-0.5">
            <span className="font-medium text-foreground">{phaseLabels[phase] || "Backup em andamento"}</span>
            <span className="font-medium">{phase === "analyzing" ? (stage.examined || 0) + " verificados • " + (stage.unchanged || 0) + " inalterados" : phase === "waiting" ? "Continuação automática" : progressLabel}</span>
          </div>
          <div className="h-1.5 rounded-full bg-secondary overflow-hidden" role="progressbar" aria-valuenow={progressPct ?? undefined} aria-valuemin={0} aria-valuemax={100}>
            {progressPct !== null ? (
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${progressPct}%` }} />
            ) : (
              <div className="h-full w-1/3 bg-primary rounded-full animate-pulse" />
            )}
          </div>
        </div>
      )}

      {showRunProgress && stage.current_file && <p className="px-4 pb-2 truncate font-mono text-[11px] text-foreground/50" title={stage.current_file}>{stage.current_file}</p>}
      {showRunProgress && stage.updated_at && <p className="px-4 pb-3 text-[11px] text-foreground/45">Último andamento: {new Date(stage.updated_at).toLocaleTimeString("pt-BR")}{Date.now() - Date.parse(stage.updated_at) > 90000 ? " — aguardando nova informação" : ""}</p>}
      {transfers.length > 0 && (
        <div className="px-4 pb-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs text-amber-700">
            <CloudUpload className="w-3.5 h-3.5 shrink-0 animate-pulse" />
            <span className="font-medium">Arquivo(s) grande(s) em transferência</span>
            <span className="text-foreground/50">— continua automaticamente até concluir</span>
          </div>
          {transfers.slice(0, 3).map(t => {
            const total = t.total_bytes || 0;
            const done = Math.min(t.next_offset || 0, total);
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            return (
              <div key={t.id}>
                <div className="flex items-center justify-between text-[11px] text-foreground/60 mb-0.5">
                  <span className="truncate pr-2" title={t.file_name}>{t.file_name}</span>
                  <span className="shrink-0 font-medium">{pct}% • {Math.round(done / 1048576)} de {Math.round(total / 1048576)} MB</span>
                </div>
                <div className="h-1.5 rounded-full bg-secondary overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {expanded && (
        <div className="border-t p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-foreground/70">
            <div><span className="font-medium text-foreground">Cliente:</span> {clientName}</div>
            <div><span className="font-medium text-foreground">Destino:</span> {storageName}</div>
            <div className="sm:col-span-2"><span className="font-medium text-foreground">Tenant:</span> {source.tenant_id || "—"}</div>
            {escopo && <div className="sm:col-span-2"><span className="font-medium text-foreground">Escopo:</span> {escopo}</div>}
            <div>
              <span className="font-medium text-foreground">Verificação amostral:</span>{" "}
              {source.last_verified_at
                ? `${new Date(source.last_verified_at).toLocaleString("pt-BR")} (${source.last_verify_status === "success" ? "amostra OK" : source.last_verify_status})`
                : "nunca"}
            </div>
            <div>
              <span className="font-medium text-foreground">Scan ransomware:</span>{" "}
              {source.last_ransomware_scan_at
                ? `${new Date(source.last_ransomware_scan_at).toLocaleString("pt-BR")} (${source.last_ransomware_status === "clean" ? "limpo" : source.last_ransomware_status})`
                : "nunca"}
            </div>
            <div><span className="font-medium text-foreground">Replicação DR:</span> {source.dr_replication_enabled ? "configurada (confirme o teste da réplica)" : "desativada"}</div>
            <div><span className="font-medium text-foreground">Teste DR amostral:</span> {source.last_dr_test_at ? `${new Date(source.last_dr_test_at).toLocaleString("pt-BR")} (${source.last_dr_test_status})` : "nunca"}</div>
            <div><span className="font-medium text-foreground">Criptografia:</span> {source.encryption_enabled ? "AES-256 ativa" : "desativada"}</div>
            <div><span className="font-medium text-foreground">Retenção:</span> {source.retention_days > 0 ? `${source.retention_days} dias` : "sem limpeza automática"}</div>
          </div>

          {isDeleting && (
            <div className="flex items-center gap-2 text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-md p-2">
              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
              <span>Exclusão no Wasabi em andamento — {Number(source.deletion_deleted_objects || 0)} objeto(s)/versão(ões) removido(s). Não inicie um novo backup.</span>
            </div>
          )}

          {source.last_error && (
            <div className="flex items-start gap-1.5 text-xs text-red-600 bg-red-50 border border-red-100 rounded-md p-2">
              <CircleAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span className="break-all">{source.last_error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" className="h-7 text-xs" disabled={busy.backing || isRunning || busy.cancelling || cancellationPending || isDeleting} onClick={onBackup}>
              <Play className="w-3 h-3 mr-1" /> {(busy.backing || isRunning) ? "Executando…" : "Backup agora"}
            </Button>
            {isRunning && (
              <Button size="sm" variant="destructive" className="h-7 text-xs" disabled={busy.cancelling} onClick={onCancel}>
                <Square className="w-3 h-3 mr-1 fill-current" /> {busy.cancelling ? "Cancelando…" : "Cancelar"}
              </Button>
            )}
            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy.verifying} onClick={onVerify}>
              <ShieldCheck className="w-3 h-3 mr-1" /> {busy.verifying ? "…" : "Verificar"}
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy.scanning} onClick={onScan}>
              <Bug className="w-3 h-3 mr-1" /> {busy.scanning ? "…" : "Scan"}
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setShowRestore(true)}>
              <HardDriveDownload className="w-3 h-3 mr-1" /> Restaurar
            </Button>
            <div className="flex-1" />
            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={onEdit} aria-label="Editar fonte">
              <Pencil className="w-3.5 h-3.5" />
            </Button>
            <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-500" disabled={isRunning || cancellationPending || busy.deleting || busy.cancelling} onClick={onDelete} aria-label="Excluir fonte e backups do storage" title={isRunning ? "Cancele o backup antes de excluir" : cancellationPending ? "Aguarde a confirmação do cancelamento" : isDeleting ? "Continuar exclusão dos backups no Wasabi" : "Excluir fonte e backups do Wasabi"}>
              {busy.deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            </Button>
          </div>

          {showRestore && (
            <SaasRestoreDialog source={source} onClose={() => setShowRestore(false)} />
          )}

          <SaasTaskManager source={source} tasks={tasks} onChanged={onTaskChanged} />
        </div>
      )}
    </Card>
  );
}

