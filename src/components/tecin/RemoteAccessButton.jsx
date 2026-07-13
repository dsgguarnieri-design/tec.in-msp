import React, { useState } from "react";
import { Monitor, Copy, Check } from "lucide-react";
import { toast } from "@/components/ui/use-toast";

export default function RemoteAccessButton({ asset, compact = false }) {
  const [copied, setCopied] = useState(false);

  if (!asset?.rustdesk_id) return null;

  const handleConnect = () => {
    if (asset.rustdesk_password) {
      navigator.clipboard.writeText(asset.rustdesk_password);
      toast({ title: "Senha copiada!", description: "Cole (Ctrl+V) quando o RustDesk pedir a senha." });
    }
    window.location.href = `rustdesk:${asset.rustdesk_id}`;
  };

  const handleCopyPassword = (e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(asset.rustdesk_password || "");
    setCopied(true);
    toast({ title: "Senha copiada" });
    setTimeout(() => setCopied(false), 2000);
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
          Acesso Remoto (RustDesk)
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
        <span className="font-mono-tech text-foreground/80">{asset.rustdesk_id}</span>
        {asset.rustdesk_password && (
          <>
            <span className="text-foreground/50 ml-2">Senha:</span>
            <span className="font-mono-tech text-foreground/80">{asset.rustdesk_password}</span>
            <button
              onClick={handleCopyPassword}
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