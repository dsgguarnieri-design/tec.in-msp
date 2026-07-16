import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, Shield, FileWarning, AlertCircle } from "lucide-react";
import { toast } from "@/components/ui/use-toast";

export default function QuarantineModal({ asset, onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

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

  if (!asset) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-white rounded-xl border border-border shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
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