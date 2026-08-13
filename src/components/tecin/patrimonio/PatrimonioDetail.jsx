import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import {
  CATEGORY_LABELS, STATUS_LABELS, STATUS_STYLES,
  formatBRL, formatDate, computeDepreciation,
  warrantyStatus, WARRANTY_STYLES, warrantyLabel, qrCodeUrl,
} from "@/utils/patrimonio";
import { Download, Pencil, Trash2, Package, ShieldAlert, Link2, FileText, Upload, Loader2 } from "lucide-react";
import PatrimonioLabel from "./PatrimonioLabel";

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border/50 pb-1">
      <span className="text-foreground/50 text-xs">{label}</span>
      <span className="text-right text-foreground font-medium text-sm">{value}</span>
    </div>
  );
}

export default function PatrimonioDetail({ open, onOpenChange, item, onEdit, onDeleted, assets, clients, canWrite }) {
  const { toast } = useToast();
  const [linkedAsset, setLinkedAsset] = useState(null);
  const [tab, setTab] = useState("detalhes");
  const [current, setCurrent] = useState(item);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setCurrent(item);
    setTab("detalhes");
  }, [item]);

  useEffect(() => {
    if (!open || !item?.linked_asset_id) { setLinkedAsset(null); return; }
    const a = (assets || []).find((x) => x.id === item.linked_asset_id);
    setLinkedAsset(a || null);
  }, [open, item, assets]);

  if (!open || !item) return null;

  const client = (clients || []).find((c) => c.id === item.client_id) || null;
  const dep = computeDepreciation(current);
  const warranty = warrantyStatus(current);

  const handleDelete = async () => {
    if (!window.confirm(`Excluir o item "${item.name}"? Esta ação não pode ser desfeita.`)) return;
    try {
      const result = await base44.functions.invoke("managePatrimonio", { action: "delete", id: item.id });
      if (result.data?.success === false) throw new Error(result.data.error);
      toast({ title: "Item excluído" });
      onOpenChange(false);
      onDeleted?.();
    } catch (err) {
      toast({ title: "Erro ao excluir", description: err.message, variant: "destructive" });
    }
  };

  const handleInvoiceUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const up = await base44.integrations.Core.UploadFile({ file });
      const res = await base44.functions.invoke("managePatrimonio", {
        action: "setInvoice",
        id: current.id,
        invoice_url: up.file_url,
        invoice_name: file.name,
      });
      if (res.data?.success === false) throw new Error(res.data.error);
      setCurrent({ ...current, invoice_url: up.file_url, invoice_name: file.name });
      toast({ title: "Nota fiscal anexada" });
      onDeleted?.();
    } catch (err) {
      toast({ title: "Erro ao anexar", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleRemoveInvoice = async () => {
    if (!window.confirm("Remover a nota fiscal anexada?")) return;
    try {
      const res = await base44.functions.invoke("managePatrimonio", {
        action: "setInvoice",
        id: current.id,
        invoice_url: "",
        invoice_name: "",
      });
      if (res.data?.success === false) throw new Error(res.data.error);
      setCurrent({ ...current, invoice_url: "", invoice_name: "" });
      toast({ title: "Nota fiscal removida" });
      onDeleted?.();
    } catch (err) {
      toast({ title: "Erro", description: err.message, variant: "destructive" });
    }
  };

  const downloadInvoice = () => {
    if (!current.invoice_url) return;
    const a = document.createElement("a");
    a.href = current.invoice_url;
    a.target = "_blank";
    a.download = current.invoice_name || "nota-fiscal";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const downloadQR = () => {
    const url = qrCodeUrl(item);
    const a = document.createElement("a");
    a.href = url;
    a.download = `qr-${item.patrimony_tag || item.id}.png`;
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const assetStatusStyle = (status) => {
    if (status === "online") return "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400";
    if (status === "warning") return "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400";
    return "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400";
  };

  const tabs = [
    { id: "detalhes", label: "Detalhes" },
    { id: "nota", label: "Nota Fiscal" },
    { id: "etiqueta", label: "Etiqueta" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="w-5 h-5 text-primary" />
            {item.name}
          </DialogTitle>
        </DialogHeader>

        <div className="flex gap-1 border-b border-border mb-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === t.id ? "border-primary text-primary" : "border-transparent text-foreground/60 hover:text-foreground"}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "detalhes" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="flex flex-col items-center gap-3">
              {item.photo_url ? (
                <img src={item.photo_url} alt={item.name} className="w-full max-w-[220px] h-44 rounded-lg object-cover border" />
              ) : (
                <div className="w-full max-w-[220px] h-44 rounded-lg border border-dashed flex items-center justify-center text-foreground/40 text-sm">Sem foto</div>
              )}
              <div className="rounded-lg border p-3 bg-white flex flex-col items-center gap-2 w-full max-w-[220px]">
                <img src={qrCodeUrl(item)} alt="QR Code do patrimônio" className="w-40 h-40" />
                <div className="text-xs font-mono text-center text-foreground/70">{item.patrimony_tag || "—"}</div>
                <Button variant="outline" size="sm" onClick={downloadQR} className="w-full">
                  <Download className="w-4 h-4 mr-1" /> Baixar QR
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Row label="Categoria" value={CATEGORY_LABELS[item.category] || item.category} />
              <Row label="Status" value={
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLES[item.status] || ""}`}>
                  {STATUS_LABELS[item.status] || item.status}
                </span>
              } />
              <Row label="Fabricante / Modelo" value={`${item.manufacturer || "—"} ${item.model || ""}`.trim()} />
              <Row label="Nº de série" value={item.serial_number || "—"} />
              <Row label="Local" value={item.location || "—"} />
              <Row label="Responsável" value={item.responsible_person || "—"} />
              <Row label="Aquisição" value={formatDate(item.purchase_date)} />
              <Row label="Valor de aquisição" value={formatBRL(item.purchase_value)} />
              {dep && (
                <>
                  <Row label="Depreciação acumulada" value={<span className="text-amber-600 dark:text-amber-400">{formatBRL(dep.accumulated)}</span>} />
                  <Row label="Valor atual" value={<span className="font-bold">{formatBRL(dep.currentValue)}</span>} />
                </>
              )}
              <div className="flex items-center gap-2 pt-1">
                <ShieldAlert className="w-4 h-4 text-foreground/50" />
                {warranty ? (
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${WARRANTY_STYLES[warranty.status]}`}>
                    {warrantyLabel(warranty.status)}{warranty.status !== "expired" && ` (${warranty.daysLeft}d)`}
                  </span>
                ) : <span className="text-xs text-foreground/40">Sem garantia informada</span>}
              </div>
              {linkedAsset && (
                <div className="mt-2 p-2.5 rounded-md bg-secondary/60 border border-border flex items-center gap-2 flex-wrap">
                  <Link2 className="w-4 h-4 text-primary" />
                  <span className="text-xs text-foreground/70">Ativo monitorado:</span>
                  <span className="text-xs font-medium text-foreground">{linkedAsset.hostname}</span>
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${assetStatusStyle(linkedAsset.status)}`}>{linkedAsset.status}</span>
                </div>
              )}
              {item.notes && (
                <div className="pt-2 text-xs text-foreground/60 border-t border-border">
                  <span className="font-medium">Obs: </span>{item.notes}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "nota" && (
          <div className="space-y-4">
            {current.invoice_url ? (
              <div className="rounded-lg border border-border p-4 flex items-center gap-3">
                <FileText className="w-8 h-8 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{current.invoice_name || "Nota fiscal"}</div>
                  <div className="text-xs text-foreground/50">Nota fiscal anexada a este item.</div>
                </div>
                <Button variant="outline" size="sm" onClick={downloadInvoice}>
                  <Download className="w-4 h-4 mr-1" /> Baixar
                </Button>
                {canWrite && (
                  <Button variant="destructive" size="sm" onClick={handleRemoveInvoice}>
                    <Trash2 className="w-4 h-4 mr-1" /> Remover
                  </Button>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border p-6 text-center">
                <FileText className="w-10 h-10 text-foreground/30 mx-auto mb-2" />
                <p className="text-sm text-foreground/60 mb-3">Nenhuma nota fiscal anexada.</p>
                {canWrite ? (
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold cursor-pointer hover:bg-primary/90 transition-colors">
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    {uploading ? "Enviando..." : "Anexar nota fiscal"}
                    <input type="file" accept="application/pdf,image/*" className="hidden" onChange={handleInvoiceUpload} disabled={uploading} />
                  </label>
                ) : (
                  <p className="text-xs text-foreground/40">Sem permissão para anexar.</p>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "etiqueta" && (
          <PatrimonioLabel item={current} client={client} />
        )}

        <DialogFooter>
          {canWrite && <Button variant="destructive" onClick={handleDelete}><Trash2 className="w-4 h-4 mr-1" /> Excluir</Button>}
          {canWrite && <Button variant="outline" onClick={() => onEdit?.(item)}><Pencil className="w-4 h-4 mr-1" /> Editar</Button>}
          <Button onClick={() => onOpenChange(false)}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}