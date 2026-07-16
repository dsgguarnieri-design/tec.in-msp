import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, Shield, FileWarning, AlertCircle, RotateCcw, Trash2, Eraser, Ban } from "lucide-react";
import { toast } from "@/components/ui/use-toast";

export default function QuarantineModal({ asset, onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  const loadQuarantine = useCallback(async () => {
    if (!asset?.av_endpoint_id) return;
    setLoading(true);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "listQuarantine",
        params: { endpointId: asset.av_endpoint_id, perPage: 100 }
      });
      if (res.data?.success) {
        setItems(res.data.data?.items || []);
      } else {
        toast({ title: "Erro ao buscar quarentena", description: res.data?.error || "Tente novamente.", variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [asset]);

  useEffect(() => {
    if (asset) loadQuarantine();
  }, [asset, loadQuarantine]);

  const handleRestore = async (item) => {
    setActionLoading(`restore-${item.id}`);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "restoreQuarantine",
        params: { itemIds: [item.id] }
      });
      if (res.data?.success) {
        toast({ title: "Restauração solicitada", description: "O arquivo será restaurado no endpoint." });
        loadQuarantine();
      } else {
        toast({ title: "Erro ao restaurar", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRemove = async (item) => {
    setActionLoading(`remove-${item.id}`);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "removeQuarantine",
        params: { itemIds: [item.id] }
      });
      if (res.data?.success) {
        toast({ title: "Remoção solicitada", description: "O arquivo será removido permanentemente." });
        loadQuarantine();
      } else {
        toast({ title: "Erro ao remover", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleBlockHash = async (item) => {
    const hash = item.details?.fileSha256;
    if (!hash) {
      toast({ title: "Hash indisponível", description: "Este item não possui hash SHA-256.", variant: "destructive" });
      return;
    }
    const confirmed = window.confirm(
      `Bloquear o hash SHA-256 deste arquivo em TODOS os endpoints?\n\n` +
      `Arquivo: ${item.details?.filePath || item.threatName}\n` +
      `Hash: ${hash.substring(0, 16)}...\n\n` +
      `O arquivo será bloqueado preventivamente em toda a rede.`
    );
    if (!confirmed) return;
    setActionLoading(`block-${item.id}`);
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "addToBlocklist",
        params: { hashes: [hash] }
      });
      if (res.data?.success) {
        toast({ title: "Hash bloqueado", description: "O arquivo foi adicionado ao blocklist global." });
      } else {
        toast({ title: "Erro ao bloquear", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleEmptyAll = async () => {
    const confirmed = window.confirm(
      `ATENÇÃO: Remover PERMANENTEMENTE todos os ${items.length} itens em quarentena de "${asset.hostname}"?\n\n` +
      `Esta ação não pode ser desfeita. Os arquivos serão excluídos definitivamente.`
    );
    if (!confirmed) return;
    setActionLoading("empty-all");
    try {
      const res = await base44.functions.invoke("bitdefenderApi", {
        action: "emptyQuarantine",
        params: { endpointId: asset.av_endpoint_id }
      });
      if (res.data?.success) {
        toast({ title: "Quarentena esvaziada", description: `Todos os itens de ${asset.hostname} foram removidos.` });
        loadQuarantine();
      } else {
        toast({ title: "Erro ao esvaziar", description: res.data?.error, variant: "destructive" });
      }
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  if (!asset) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-card rounded-xl border border-border shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <FileWarning className="w-5 h-5 text-primary" />
            <div>
              <h3 className="text-sm font-heading font-bold text-foreground">Quarentena — {asset.hostname}</h3>
              <p className="text-xs text-foreground/50">Itens em quarentena no Bitdefender</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-md hover:bg-secondary transition-colors">
            <X className="w-5 h-5 text-foreground/50" />
          </button>
        </div>

        {/* Empty all button */}
        {!loading && items.length > 0 && (
          <div className="px-5 py-2 border-b border-border bg-secondary/30">
            <button
              onClick={handleEmptyAll}
              disabled={actionLoading === "empty-all"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-300 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
            >
              {actionLoading === "empty-all" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eraser className="w-3.5 h-3.5" />}
              Esvaziar Tudo ({items.length})
            </button>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-12">
              <Shield className="w-10 h-10 text-green-500 mx-auto mb-2" />
              <p className="text-sm font-medium text-foreground/70">Nenhum item em quarentena</p>
              <p className="text-xs text-foreground/40 mt-1">Este endpoint está limpo.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div key={item.id || idx} className="rounded-lg border border-border p-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-foreground truncate">
                        {item.details?.filePath || item.threatName || "Item desconhecido"}
                      </div>
                      {item.threatName && (
                        <div className="text-xs text-foreground/60 mt-0.5">Ameaça: {item.threatName}</div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        {item.quarantinedOn && (
                          <span className="text-xs text-foreground/40">
                            {new Date(item.quarantinedOn).toLocaleString("pt-BR")}
                          </span>
                        )}
                        {item.endpointIP && (
                          <span className="text-xs text-foreground/40">IP: {item.endpointIP}</span>
                        )}
                        {item.canBeRestored !== undefined && (
                          <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${item.canBeRestored ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                            {item.canBeRestored ? "Restaurável" : "Bloqueado"}
                          </span>
                        )}
                      </div>
                      {/* File hash */}
                      {item.details?.fileSha256 && (
                        <div className="mt-1.5 text-[10px] font-mono text-foreground/40 break-all">
                          SHA-256: {item.details.fileSha256}
                        </div>
                      )}
                      {/* Action buttons */}
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        <button
                          onClick={() => handleRestore(item)}
                          disabled={!item.canBeRestored || actionLoading === `restore-${item.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-green-500 hover:text-green-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {actionLoading === `restore-${item.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                          Restaurar
                        </button>
                        <button
                          onClick={() => handleRemove(item)}
                          disabled={!item.canBeRemoved || actionLoading === `remove-${item.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-red-500 hover:text-red-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {actionLoading === `remove-${item.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                          Remover
                        </button>
                        {item.details?.fileSha256 && (
                          <button
                            onClick={() => handleBlockHash(item)}
                            disabled={actionLoading === `block-${item.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border text-xs font-medium text-foreground/70 hover:border-purple-500 hover:text-purple-600 transition-colors disabled:opacity-40"
                            title="Bloquear hash em todos os endpoints"
                          >
                            {actionLoading === `block-${item.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Ban className="w-3 h-3" />}
                            Bloquear Hash
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}