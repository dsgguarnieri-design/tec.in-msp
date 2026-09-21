import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { Cloud, Plus, Trash2, Play, Link2, Mail, Files, MessageSquare, HardDrive, ShieldCheck, Bug, Pencil } from "lucide-react";
import AddSaaSSourceDialog from "./AddSaaSSourceDialog";

const PROVIDER_CONFIG = {
  onedrive: { label: "OneDrive", icon: HardDrive, color: "text-blue-600" },
  exchange_mail: { label: "E-mail (Exchange)", icon: Mail, color: "text-orange-600" },
  sharepoint: { label: "SharePoint", icon: Files, color: "text-teal-600" },
  teams: { label: "Teams", icon: MessageSquare, color: "text-indigo-600" },
  gdrive: { label: "Google Drive", icon: HardDrive, color: "text-green-600" },
  gmail: { label: "Gmail", icon: Mail, color: "text-red-600" },
};

const STATUS_STYLES = {
  connected: "bg-green-100 text-green-700",
  error: "bg-red-100 text-red-700",
  disconnected: "bg-gray-100 text-gray-500",
};

const BACKUP_STATUS_STYLES = {
  success: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-700",
  running: "bg-blue-100 text-blue-700 animate-pulse",
  never: "bg-gray-100 text-gray-500",
};

export default function SaaSSourcePanel({ sources, clients, connections, onDataChange }) {
  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [backing, setBacking] = useState(null);
  const [consenting, setConsenting] = useState(null);
  const [verifying, setVerifying] = useState(null);
  const [scanning, setScanning] = useState(null);
  const { toast } = useToast();

  const getClientName = (clientId) => clients.find(c => c.id === clientId)?.name || "—";
  const getStorageName = (storageId) => connections.find(c => c.id === storageId)?.display_name || "—";

  const handleConsent = async (source) => {
    setConsenting(source.id);
    try {
      const resp = await base44.functions.invoke("m365AdminConsent", { tenant_id: source.tenant_id });
      if (resp.data?.success && resp.data?.consent_url) {
        window.open(resp.data.consent_url, "_blank");
        toast({ title: "Consentimento solicitado", description: "Abra o link e faça login como admin do tenant do cliente." });
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha ao gerar URL", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setConsenting(null);
    }
  };

  const handleBackup = async (source) => {
    setBacking(source.id);
    try {
      const resp = await base44.functions.invoke("dispatchSaaSBackup", { source_id: source.id });
      if (resp.data?.success) {
        const r = resp.data.results?.find(x => x.source_id === source.id);
        if (r?.has_issues) {
          toast({ title: "Backup concluído com pendências", description: r.issue_summary, variant: "destructive" });
        } else {
          toast({ title: "Backup concluído", description: `${r?.items_count ?? 0} itens copiados` });
        }
        onDataChange();
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha no backup", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setBacking(null);
    }
  };

  const handleScanRansomware = async (source) => {
    setScanning(source.id);
    try {
      const resp = await base44.functions.invoke("detectRansomware", { source_id: source.id });
      if (resp.data?.success) {
        const result = resp.data.results?.find(r => r.source_id === source.id);
        if (result?.suspicious) {
          toast({ title: "⚠️ Ransomware suspeito!", description: result.threats?.join("; "), variant: "destructive" });
        } else {
          toast({ title: "Scan concluído", description: "Nenhuma anomalia detectada" });
        }
        onDataChange();
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha no scan", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setScanning(null);
    }
  };

  const handleVerify = async (source) => {
    setVerifying(source.id);
    try {
      const resp = await base44.functions.invoke("verifySaaSBackup", { source_id: source.id });
      if (resp.data?.success) {
        toast({ title: "Verificação concluída", description: `${resp.data.verified} fonte(s) verificada(s)` });
        onDataChange();
      } else {
        toast({ title: "Erro", description: resp.data?.error || "Falha na verificação", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setVerifying(null);
    }
  };

  const handleDelete = async (source) => {
    if (!confirm(`Remover a fonte SaaS "${source.display_name || source.provider}"?`)) return;
    try {
      await base44.entities.SaaSSource.delete(source.id);
      toast({ title: "Fonte removida" });
      onDataChange();
    } catch (e) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    }
  };

  const isM365 = (provider) => ["onedrive", "exchange_mail", "sharepoint", "teams"].includes(provider);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Backup SaaS (Cloud-to-Cloud)</h2>
          <p className="text-sm text-foreground/50">Backup de OneDrive, Exchange, SharePoint e Google Workspace do tenant do cliente</p>
        </div>
        <Button size="sm" onClick={() => { setEditItem(null); setShowAdd(true); }}>
          <Plus className="w-4 h-4 mr-1.5" /> Adicionar Fonte
        </Button>
      </div>

      {sources.length === 0 ? (
        <Card className="p-10 text-center">
          <Cloud className="w-10 h-10 mx-auto text-foreground/20 mb-3" />
          <p className="text-foreground/50 mb-3">Nenhuma fonte SaaS conectada</p>
          <Button size="sm" variant="outline" onClick={() => { setEditItem(null); setShowAdd(true); }}>
            <Plus className="w-4 h-4 mr-1.5" /> Conectar Microsoft 365 / Google Workspace
          </Button>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {sources.map(source => {
            const cfg = PROVIDER_CONFIG[source.provider] || { label: source.provider, icon: Cloud, color: "" };
            const Icon = cfg.icon;
            return (
              <Card key={source.id} className="p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <Icon className={`w-5 h-5 ${cfg.color}`} />
                    <div>
                      <p className="font-medium text-sm text-foreground">{source.display_name || cfg.label}</p>
                      <p className="text-xs text-foreground/50">{cfg.label}</p>
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_STYLES[source.status] || ""}`}>
                    {source.status}
                  </span>
                </div>

                <div className="text-xs text-foreground/60 space-y-0.5">
                  <div><span className="font-medium">Cliente:</span> {getClientName(source.client_id)}</div>
                  <div><span className="font-medium">Tenant:</span> {source.tenant_id ? source.tenant_id.slice(0, 20) + "…" : "—"}</div>
                  <div><span className="font-medium">Destino:</span> {getStorageName(source.destination_storage_id)}</div>
                  {source.provider === "onedrive" && (
                    <div>
                      <span className="font-medium">Escopo:</span>{" "}
                      {Array.isArray(source.folder_selection) && source.folder_selection.length > 0
                        ? `${source.folder_selection.length} pasta(s) específica(s)`
                        : "todas as pastas"}
                    </div>
                  )}
                  {source.last_backup_at && (
                    <div><span className="font-medium">Último backup:</span> {new Date(source.last_backup_at).toLocaleString("pt-BR")}</div>
                  )}
                  {source.items_backed_up > 0 && (
                    <div><span className="font-medium">Itens:</span> {source.items_backed_up} • {source.storage_used_mb?.toFixed(1) || 0} MB</div>
                  )}
                  {source.last_verified_at && (
                    <div><span className="font-medium">Verificação:</span> {new Date(source.last_verified_at).toLocaleString("pt-BR")}</div>
                  )}
                  {source.last_ransomware_scan_at && (
                    <div><span className="font-medium">Scan ransomware:</span> {new Date(source.last_ransomware_scan_at).toLocaleString("pt-BR")}</div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${BACKUP_STATUS_STYLES[source.last_backup_status] || ""}`}>
                    {source.last_backup_status}
                  </span>
                  {source.last_verify_status && source.last_verify_status !== "never" && (
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${source.last_verify_status === "success" ? "bg-teal-100 text-teal-700" : "bg-red-100 text-red-700"}`}>
                      {source.last_verify_status === "success" ? "íntegro" : "corrompido"}
                    </span>
                  )}
                  {source.last_ransomware_status && source.last_ransomware_status !== "never" && (
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${source.last_ransomware_status === "clean" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                      {source.last_ransomware_status === "clean" ? "limpo" : "⚠ suspeito"}
                    </span>
                  )}
                  {source.last_error && (
                    <span className="text-xs text-red-500 truncate flex-1" title={source.last_error}>{source.last_error}</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 pt-1 border-t">
                  {isM365(source.provider) && (
                    <Button size="sm" variant="outline" className="h-7 text-xs" disabled={consenting === source.id} onClick={() => handleConsent(source)}>
                      <Link2 className="w-3 h-3 mr-1" /> {consenting === source.id ? "…" : "Consentimento"}
                    </Button>
                  )}
                  <Button size="sm" variant="default" className="h-7 text-xs" disabled={backing === source.id} onClick={() => handleBackup(source)}>
                    <Play className="w-3 h-3 mr-1" /> {backing === source.id ? "Executando…" : "Backup agora"}
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={verifying === source.id} onClick={() => handleVerify(source)}>
                    <ShieldCheck className="w-3 h-3 mr-1" /> {verifying === source.id ? "…" : "Verificar"}
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={scanning === source.id} onClick={() => handleScanRansomware(source)}>
                    <Bug className="w-3 h-3 mr-1" /> {scanning === source.id ? "…" : "Scan"}
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setEditItem(source); setShowAdd(true); }}>
                    <Pencil className="w-3 h-3" />
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 text-xs ml-auto text-red-500" onClick={() => handleDelete(source)}>
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {showAdd && (
        <AddSaaSSourceDialog
          key={editItem?.id || "new"}
          clients={clients}
          connections={connections}
          onClose={() => { setShowAdd(false); setEditItem(null); }}
          onSaved={() => { setShowAdd(false); setEditItem(null); onDataChange(); }}
          editItem={editItem}
        />
      )}
    </div>
  );
}