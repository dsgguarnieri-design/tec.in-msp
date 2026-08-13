import React, { useState, useMemo } from "react";
import { X, FileText, FileBarChart, Loader2, CheckSquare, Square } from "lucide-react";
import { exportPatrimonioPDF } from "@/utils/exportPatrimonioPDF";
import { toast } from "@/components/ui/use-toast";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/utils/patrimonio";

export default function PatrimonioReportModal({ items, clients, onClose }) {
  const [reportType, setReportType] = useState("simple");
  const [selectedIds, setSelectedIds] = useState([]);
  const [generating, setGenerating] = useState(false);

  const clientMap = useMemo(() => {
    const map = {};
    clients.forEach((c) => { map[c.id] = c; });
    return map;
  }, [clients]);

  const allSelected = selectedIds.length === items.length;
  const noneSelected = selectedIds.length === 0;

  const toggleItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : items.map((i) => i.id));
  };

  const handleGenerate = async () => {
    const selected = allSelected
      ? items
      : items.filter((i) => selectedIds.includes(i.id));

    if (selected.length === 0) {
      toast({ title: "Selecione ao menos um item", variant: "destructive" });
      return;
    }

    const selectedClient = selected.length > 0 ? clientMap[selected[0].client_id] : null;
    const clientName = selectedClient?.name;

    setGenerating(true);
    try {
      await exportPatrimonioPDF({
        items: selected,
        clients,
        reportType,
        clientName,
      });
      toast({ title: "Relatório gerado!", description: `${selected.length} item(ns) · tipo ${reportType === "simple" ? "simplificado" : "completo"}.` });
      onClose();
    } catch (err) {
      console.error(err);
      toast({ title: "Erro ao gerar relatório", description: err.message || "Tente novamente.", variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-foreground/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border shrink-0">
          <div>
            <h2 className="text-lg font-heading font-bold text-foreground">Gerar Relatório de Patrimônio</h2>
            <p className="text-xs text-foreground/50 mt-0.5">Selecione os itens e o tipo de relatório</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-md hover:bg-secondary transition-colors">
            <X className="w-5 h-5 text-foreground/50" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Report Type */}
          <div>
            <h3 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider mb-3">Tipo de Relatório</h3>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setReportType("simple")}
                className={`text-left p-4 rounded-xl border-2 transition-all ${
                  reportType === "simple"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/30"
                }`}
              >
                <FileText className={`w-6 h-6 mb-2 ${reportType === "simple" ? "text-primary" : "text-foreground/40"}`} />
                <h4 className="text-sm font-heading font-bold text-foreground">Simplificado</h4>
                <p className="text-xs text-foreground/50 mt-1">Resumo em tabela: etiqueta, item, empresa, local, responsável e status.</p>
              </button>
              <button
                onClick={() => setReportType("complete")}
                className={`text-left p-4 rounded-xl border-2 transition-all ${
                  reportType === "complete"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/30"
                }`}
              >
                <FileBarChart className={`w-6 h-6 mb-2 ${reportType === "complete" ? "text-primary" : "text-foreground/40"}`} />
                <h4 className="text-sm font-heading font-bold text-foreground">Completo</h4>
                <p className="text-xs text-foreground/50 mt-1">Todas as informações: hardware, localização, aquisição, depreciação, garantia e observações.</p>
              </button>
            </div>
          </div>

          {/* Item Selection */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-heading font-bold text-foreground/60 uppercase tracking-wider">
                Selecionar Itens ({selectedIds.length} de {items.length})
              </h3>
              <button
                onClick={toggleAll}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                {allSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                {allSelected ? "Desmarcar todos" : "Selecionar todos"}
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto rounded-xl border border-border divide-y divide-border">
              {items.map((it) => {
                const isSelected = selectedIds.includes(it.id) || allSelected;
                const client = clientMap[it.client_id];
                return (
                  <button
                    key={it.id}
                    onClick={() => toggleItem(it.id)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-secondary/30 transition-colors text-left"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-4 h-4 text-primary shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-foreground/30 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-medium text-foreground truncate block">{it.name}</span>
                      <span className="text-xs text-foreground/40">
                        {it.patrimony_tag || "—"} · {client?.name || it.client_name || "—"} · {CATEGORY_LABELS[it.category] || it.category}
                      </span>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 bg-secondary text-foreground/60">
                      {STATUS_LABELS[it.status] || it.status}
                    </span>
                  </button>
                );
              })}
            </div>

            {noneSelected && !allSelected && (
              <p className="text-xs text-foreground/40 mt-2">Selecione ao menos um item ou "Selecionar todos".</p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 p-5 border-t border-border shrink-0">
          <p className="text-xs text-foreground/50">
            {allSelected ? `${items.length} item(ns) selecionado(s)` : `${selectedIds.length} item(ns) selecionado(s)`}
            {" · "}
            {reportType === "simple" ? "Relatório Simplificado" : "Relatório Completo"}
          </p>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-md border border-border text-sm text-foreground/70 hover:border-primary hover:text-primary font-medium transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={handleGenerate}
              disabled={generating || (noneSelected && !allSelected)}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              {generating ? "Gerando..." : "Gerar PDF"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}