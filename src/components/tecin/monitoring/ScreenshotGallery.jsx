import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { formatDateTime } from "@/utils/formatDate";
import { toast } from "@/components/ui/use-toast";
import {
  Camera, ChevronLeft, ChevronRight, Download, ExternalLink,
  Loader2, Monitor, Search, Trash2, UserRound, X,
} from "lucide-react";

const getScreenshotFileName = (screenshot, fallback = "captura") => {
  const timestamp = screenshot?.captured_at
    ? new Date(screenshot.captured_at).toISOString().slice(0, 19).replace(/:/g, "-")
    : "sem-data";
  const hostname = String(screenshot?.hostname || fallback)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || fallback;
  const extMatch = String(screenshot?.file_url || "").match(/\.([a-z0-9]+)(?:\?.*)?$/i);
  const ext = extMatch?.[1] || "png";
  return `${hostname}-${timestamp}.${ext}`;
};

const downloadScreenshot = async (screenshot) => {
  if (!screenshot?.file_url) return;

  try {
    const response = await fetch(screenshot.file_url, { cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível baixar a captura.");

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = getScreenshotFileName(screenshot);
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
  } catch (error) {
    toast({
      title: "Não foi possível baixar a captura",
      description: error.message || "Tente novamente em instantes.",
      variant: "destructive",
    });
  }
};

export default function ScreenshotGallery({ screenshots, canDelete = false, onDeleted }) {
  const [selected, setSelected] = useState(null);
  const [visibleCount, setVisibleCount] = useState(12);
  const [search, setSearch] = useState("");
  const [deletingId, setDeletingId] = useState("");

  const sorted = useMemo(() => [...screenshots]
    .filter((screenshot) => {
      const term = search.trim().toLowerCase();
      if (!term) return true;
      return [screenshot.hostname, screenshot.username, screenshot.requested_by]
        .some((value) => String(value || "").toLowerCase().includes(term));
    })
    .sort((a, b) => new Date(b.captured_at || 0) - new Date(a.captured_at || 0)), [screenshots, search]);

  const visible = sorted.slice(0, visibleCount);
  const selectedIndex = selected ? sorted.findIndex((item) => item.id === selected.id) : -1;

  const handleDelete = async (screenshot) => {
    if (!canDelete || !screenshot?.id) return;
    const confirmed = window.confirm(`Excluir permanentemente a captura de ${screenshot.hostname || "este ativo"}?`);
    if (!confirmed) return;
    setDeletingId(screenshot.id);
    try {
      await base44.entities.AssetScreenshot.delete(screenshot.id);
      setSelected((current) => current?.id === screenshot.id ? null : current);
      onDeleted?.(screenshot.id);
      toast({ title: "Captura excluída", description: "A imagem foi removida do histórico de monitoramento." });
    } catch (error) {
      toast({
        title: "Não foi possível excluir",
        description: error.message || "Verifique sua permissão e tente novamente.",
        variant: "destructive",
      });
    } finally {
      setDeletingId("");
    }
  };

  const moveSelection = (direction) => {
    if (selectedIndex < 0 || sorted.length < 2) return;
    const nextIndex = (selectedIndex + direction + sorted.length) % sorted.length;
    setSelected(sorted[nextIndex]);
  };

  return (
    <div className="bg-card rounded-xl border border-border p-4 flex flex-col min-w-0">
      <div className="flex items-start justify-between gap-3 mb-4 shrink-0">
        <div>
          <h3 className="text-sm font-heading font-bold text-foreground uppercase tracking-wide">Capturas de tela</h3>
          <p className="mt-0.5 text-xs text-foreground/45">Evidências organizadas por equipamento, usuário e horário.</p>
        </div>
        <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground/60">
          {screenshots.length} {screenshots.length === 1 ? "captura" : "capturas"}
        </span>
      </div>

      {screenshots.length > 0 && (
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/35" />
          <input
            value={search}
            onChange={(event) => { setSearch(event.target.value); setVisibleCount(12); }}
            placeholder="Buscar por ativo, usuário ou solicitante..."
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
      )}

      {screenshots.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border py-12 text-center">
          <Camera className="w-8 h-8 text-foreground/20 mx-auto mb-2" />
          <p className="text-sm font-medium text-foreground/50">Nenhuma captura disponível</p>
          <p className="mt-1 text-xs text-foreground/35">Solicite uma captura no ativo para iniciar o histórico.</p>
        </div>
      ) : sorted.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-foreground/45">
          Nenhuma captura corresponde à busca.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 overflow-y-auto max-h-[520px] pr-1">
            {visible.map((screenshot) => (
              <article key={screenshot.id} className="group overflow-hidden rounded-xl border border-border bg-background transition hover:border-primary/50 hover:shadow-md">
                <button type="button" onClick={() => setSelected(screenshot)} className="relative block w-full overflow-hidden bg-secondary/30 text-left">
                  <img
                    src={screenshot.file_url}
                    alt={`Captura de ${screenshot.hostname || "ativo"}`}
                    loading="lazy"
                    className="aspect-video w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  />
                  <span className="absolute left-2 top-2 rounded-md bg-slate-950/70 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-sm">
                    {screenshot.captured_at ? formatDateTime(screenshot.captured_at) : "Horário indisponível"}
                  </span>
                </button>
                <div className="flex items-start gap-2 p-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Monitor className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-foreground">{screenshot.hostname || "Ativo sem nome"}</p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-foreground/50">
                      <UserRound className="h-3 w-3 shrink-0" /> {screenshot.username || "Usuário não identificado"}
                    </p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(screenshot)}
                      disabled={deletingId === screenshot.id}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-foreground/35 transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                      aria-label="Excluir captura"
                      title="Excluir captura"
                    >
                      {deletingId === screenshot.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {visibleCount < sorted.length && (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + 12)}
              className="mt-3 shrink-0 rounded-md border border-border py-2 text-xs font-semibold text-primary transition hover:bg-primary/5"
            >
              Ver mais ({sorted.length - visibleCount} restantes)
            </button>
          )}
        </>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-card shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-heading text-base font-bold text-foreground">{selected.hostname || "Captura de tela"}</p>
                <p className="text-xs text-foreground/50">{selected.captured_at ? formatDateTime(selected.captured_at) : "Data não informada"}</p>
              </div>
              <div className="flex items-center gap-1">
                <a href={selected.file_url} target="_blank" rel="noreferrer" className="inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground/60 hover:bg-secondary" title="Abrir imagem original">
                  <ExternalLink className="h-4 w-4" />
                </a>
                <button type="button" onClick={() => void downloadScreenshot(selected)} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground/60 hover:bg-secondary" title="Baixar captura">
                  <Download className="h-4 w-4" />
                </button>
                {canDelete && (
                  <button type="button" onClick={() => handleDelete(selected)} disabled={deletingId === selected.id} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-destructive hover:bg-destructive/10 disabled:opacity-50" title="Excluir captura">
                    {deletingId === selected.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  </button>
                )}
                <button type="button" onClick={() => setSelected(null)} className="inline-flex h-9 w-9 items-center justify-center rounded-md text-foreground/60 hover:bg-secondary" aria-label="Fechar">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="relative flex min-h-[280px] items-center justify-center overflow-auto bg-slate-950 p-2 lg:min-h-[560px]">
                {sorted.length > 1 && (
                  <button type="button" onClick={() => moveSelection(-1)} className="absolute left-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75" aria-label="Captura anterior">
                    <ChevronLeft className="h-6 w-6" />
                  </button>
                )}
                <img src={selected.file_url} alt={selected.hostname || "Captura"} className="max-h-[72vh] max-w-full object-contain" />
                {sorted.length > 1 && (
                  <button type="button" onClick={() => moveSelection(1)} className="absolute right-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75" aria-label="Próxima captura">
                    <ChevronRight className="h-6 w-6" />
                  </button>
                )}
              </div>
              <aside className="space-y-4 overflow-y-auto border-t border-border p-4 lg:border-l lg:border-t-0">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-foreground/40">Equipamento</p>
                  <p className="mt-1 text-sm font-semibold text-foreground">{selected.hostname || "Não informado"}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-foreground/40">Usuário Windows</p>
                  <p className="mt-1 break-all text-sm text-foreground/75">{selected.username || "Não identificado"}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-foreground/40">Capturada em</p>
                  <p className="mt-1 text-sm text-foreground/75">{selected.captured_at ? formatDateTime(selected.captured_at) : "Não informado"}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-foreground/40">Solicitada em</p>
                  <p className="mt-1 text-sm text-foreground/75">{selected.requested_at ? formatDateTime(selected.requested_at) : "Captura automática"}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-foreground/40">Solicitante</p>
                  <p className="mt-1 break-all text-sm text-foreground/75">{selected.requested_by || "Sistema/agente"}</p>
                </div>
                <div className="rounded-lg bg-secondary/60 p-3 text-xs text-foreground/55">
                  Captura {selectedIndex + 1} de {sorted.length} no resultado atual.
                </div>
              </aside>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
