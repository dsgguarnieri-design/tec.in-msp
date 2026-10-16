import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Plus, Cloud, Trash2, RefreshCw, Server, CheckCircle, XCircle, Pencil } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import AddStorageDialog from "./AddStorageDialog";

export default function StorageConnectionPanel({ connections, clients, assets, onDataChange, onStorageUsage }) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [testing, setTesting] = useState(null);
  const testRetryRef = useRef(null);
  useEffect(() => () => { if (testRetryRef.current) window.clearTimeout(testRetryRef.current); }, []);

  const handleDelete = async (id) => {
    if (!confirm("Remover esta conexão de storage? Os jobs associados serão pausados.")) return;
    try {
      await base44.entities.StorageConnection.delete(id);
      toast({ title: "Storage removido" });
      onDataChange();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    }
  };

  const handleTest = async (conn) => {
    if (testing) return;
    setTesting(conn.id);
    let awaitingLimit = false;
    try {
      const res = await base44.functions.invoke("checkStorageHealth", { connection_id: conn.id });
      const result = res?.data || res;
      if (!result?.success) throw new Error(result?.error || "Bucket inacessível");
      if (result.measurement) onStorageUsage?.([result.measurement]);
      toast({
        title: "Conexão testada com sucesso",
        description: result?.used_gb != null ? `Uso do bucket: ${result.used_gb.toFixed(1)} GB` : undefined,
      });
      onDataChange();
    } catch (err) {
      // Limite de requisicoes da plataforma e transitorio e nao indica falha
      // do storage: tenta de novo em silencio em vez de acusar "Erro no teste"
      if (/rate limit|too many|429/i.test(String(err?.message || ""))) {
        awaitingLimit = true;
        if (!testRetryRef.current) {
          testRetryRef.current = window.setTimeout(() => { testRetryRef.current = null; handleTest(conn); }, 30000);
        }
      } else {
        toast({ title: "Erro no teste", description: err.message, variant: "destructive" });
        onDataChange();
      }
    } finally {
      if (!awaitingLimit) setTesting(null);
    }
  };

  const getClientName = (clientId) => clients.find(c => c.id === clientId)?.name || "—";
  const getAssetName = (assetId) => assets?.find(a => a.id === assetId)?.hostname || "—";

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground">Conexões de Storage</h2>
        <Button onClick={() => { setEditItem(null); setShowAdd(true); }} size="sm">
          <Plus className="w-4 h-4 mr-1" /> Adicionar Storage
        </Button>
      </div>
      {connections.length === 0 ? (
        <div className="text-center py-12 text-foreground/40">
          <Cloud className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Nenhuma conexão de storage configurada.</p>
          <p className="text-sm">Clique em "Adicionar Storage" para começar.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {connections.map(conn => (
            <div key={conn.id} className="bg-card rounded-lg border border-border p-4">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <Server className="w-4 h-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium text-foreground text-sm truncate">{conn.display_name}</div>
                    <div className="text-xs text-foreground/50 truncate">{getClientName(conn.client_id)}</div>
                  </div>
                </div>
                {conn.status === "connected" ? (
                  <CheckCircle className="w-5 h-5 text-green-500 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                )}
              </div>
              <div className="text-xs text-foreground/60 space-y-0.5 mb-3">
                <div><span className="font-medium">Tipo:</span> {conn.provider_label || conn.storage_type}</div>
                {conn.asset_id && <div><span className="font-medium">Máquina:</span> {getAssetName(conn.asset_id)}</div>}
                {conn.bucket && <div><span className="font-medium">Bucket:</span> {conn.bucket}</div>}
                {conn.local_path && <div><span className="font-medium">Caminho:</span> {conn.local_path}</div>}
                {conn.smb_path && <div><span className="font-medium">Compartilhamento:</span> {conn.smb_path}</div>}
                {conn.cloud_account_email && (
                  <div className="flex items-center gap-1">
                    <span className="font-medium">Conta:</span>
                    <span className="text-primary font-medium">{conn.cloud_account_email}</span>
                  </div>
                )}
                {conn.storage_used_gb != null && (
                  <div>
                    <span className="font-medium">Usado:</span> {(conn.storage_used_gb || 0).toFixed(1)} GB
                    {conn.storage_quota_gb ? ` / ${conn.storage_quota_gb} GB` : ""}
                  </div>
                )}
                {conn.storage_usage_updated_at && <div className="pt-1 text-foreground/40">Uso atualizado em {new Date(conn.storage_usage_updated_at).toLocaleString("pt-BR")}</div>}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => { setEditItem(conn); setShowAdd(true); }}>
                  <Pencil className="w-3.5 h-3.5 mr-1" /> Editar
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleTest(conn)} disabled={testing === conn.id}>
                  <RefreshCw className={`w-3.5 h-3.5 mr-1 ${testing === conn.id ? "animate-spin" : ""}`} /> Testar
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleDelete(conn.id)} className="text-destructive hover:text-destructive">
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> Remover
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <AddStorageDialog
        key={editItem?.id || "new"}
        open={showAdd}
        onOpenChange={(v) => { setShowAdd(v); if (!v) setEditItem(null); }}
        clients={clients}
        assets={assets || []}
        onCreated={onDataChange}
        editItem={editItem}
      />
    </div>
  );
}