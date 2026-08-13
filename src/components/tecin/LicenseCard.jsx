import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { KeyRound, Loader2, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { useIsDemoMode } from "@/contexts/DemoModeContext";

export default function LicenseCard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const isDemoMode = useIsDemoMode();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await base44.functions.invoke("bitdefenderApi", { action: "getLicenseInfo" });
        if (active) {
          if (res.data?.success) setData(res.data.data);
          else setData(null);
        }
      } catch {
        if (active) setData(null);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  if (isDemoMode) return null;

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-4 py-2 rounded-md border border-border text-sm text-foreground/60">
        <Loader2 className="w-4 h-4 animate-spin" />
        Licenças...
      </div>
    );
  }

  if (!data) return null;

  const used = data.usedSlots ?? 0;
  const total = data.totalSlots ?? 0;
  const percent = total > 0 ? Math.round((used / total) * 100) : 0;
  const expiryDate = data.expiryDate ? new Date(data.expiryDate) : null;
  const daysUntilExpiration = expiryDate
    ? Math.ceil((expiryDate - new Date()) / (1000 * 60 * 60 * 24))
    : null;
  const isExpiring = daysUntilExpiration !== null && daysUntilExpiration <= 30 && daysUntilExpiration >= 0;
  const isExpired = daysUntilExpiration !== null && daysUntilExpiration < 0;

  return (
    <div className="flex items-center gap-3 px-4 py-2 rounded-md border border-border bg-secondary/30">
      <KeyRound className="w-4 h-4 text-primary shrink-0" />
      <div className="flex flex-col">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-foreground">{used} / {total}</span>
          <span className="text-[10px] text-foreground/50">licenças</span>
        </div>
        {total > 0 && (
          <div className="w-24 h-1.5 bg-border rounded-full mt-0.5 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                percent >= 90 ? "bg-red-500" : percent >= 70 ? "bg-amber-500" : "bg-green-500"
              }`}
              style={{ width: `${Math.min(percent, 100)}%` }}
            />
          </div>
        )}
      </div>
      {isExpired ? (
        <div className="flex items-center gap-1 text-xs text-red-600" title="Licença expirada">
          <XCircle className="w-3.5 h-3.5" />
          Expirada
        </div>
      ) : isExpiring ? (
        <div className="flex items-center gap-1 text-xs text-amber-600" title={`Expira em ${daysUntilExpiration} dias`}>
          <AlertTriangle className="w-3.5 h-3.5" />
          {daysUntilExpiration}d
        </div>
      ) : (
        <div className="flex items-center gap-1 text-xs text-green-600" title="Licença ativa">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Ativa
        </div>
      )}
    </div>
  );
}