import React, { useState } from "react";
import { Monitor, Copy, Check } from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { hasPermission } from "@/utils/permissions";

export default function RemoteAccessButton({ asset, compact = false }) {
  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const { user } = useAuth();
  const canCopy = hasPermission(user,"assets.read") && (hasPermission(user,"assets.write") || hasPermission(user,"agent.use"));

  if (!asset?.anydesk_id) return null;

  const handleConnect = () => {
    window.location.href = `anydesk:${asset.anydesk_id}`;
  };

  const handleCopyPassword = async (e) => {
    e.stopPropagation();
    if(copying)return;
    setCopying(true);
    try {
      const response = await base44.functions.invoke("getAssetRemoteCredential",{asset_id:asset.id});
      if(!response.data?.success)throw new Error(response.data?.error || "Acesso negado");
      await navigator.clipboard.writeText(response.data.password);
      setCopied(true);
      toast({title:"Senha copiada",description:"Cole no AnyDesk. A consulta foi registrada na auditoria."});
      setTimeout(()=>setCopied(false),2000);
    } catch(error) {
      toast({title:"Não foi possível copiar",description:error.response?.data?.error || error.message,variant:"destructive"});
    } finally {setCopying(false);}
  };

  if (compact) {
    return (
      <button
        onClick={handleConnect}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-purple-500 text-purple-700 text-sm font-semibold hover:bg-purple-50 transition-colors"
      >
        <Monitor className="w-4 h-4" />
        Acesso Remoto
      </button>
    );
  }

  return (
    <div className="rounded-lg border border-purple-200 bg-purple-50/50 p-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 text-xs font-heading font-bold text-purple-700 uppercase tracking-wider">
          <Monitor className="w-3.5 h-3.5" />
          Acesso Remoto (AnyDesk)
        </div>
        <button
          onClick={handleConnect}
          className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md bg-purple-600 text-white font-semibold hover:bg-purple-700 transition-colors"
        >
          <Monitor className="w-3 h-3" />
          Conectar
        </button>
      </div>
      <div className="flex items-center gap-2 text-xs flex-wrap">
        <span className="text-foreground/50">ID:</span>
        <span className="font-mono-tech text-foreground/80">{asset.anydesk_id}</span>
        {canCopy && (
          <>
            <span className="text-foreground/50 ml-2">Senha:</span>
            <span className="font-mono-tech text-foreground/80">••••••••</span>
            <button
              onClick={handleCopyPassword}
              disabled={copying}
              className="p-0.5 rounded hover:bg-purple-100 text-purple-600 transition-colors"
              title="Copiar senha"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            </button>
          </>
        )}
      </div>
    </div>
  );
}