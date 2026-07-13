import React, { useState } from "react";
import { formatDateTime } from "@/utils/formatDate";
import { Camera, X } from "lucide-react";

export default function ScreenshotGallery({ screenshots }) {
  const [selected, setSelected] = useState(null);
  const [visibleCount, setVisibleCount] = useState(12);

  const sorted = [...screenshots].sort((a, b) =>
    new Date(b.captured_at || 0) - new Date(a.captured_at || 0)
  );
  const visible = sorted.slice(0, visibleCount);

  return (
    <div className="bg-white rounded-xl border border-border p-4 flex flex-col">
      <div className="flex items-center justify-between mb-4 shrink-0">
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider">Capturas de Tela</h3>
        {screenshots.length > 0 && (
          <span className="text-xs text-foreground/40">{screenshots.length} total</span>
        )}
      </div>
      {screenshots.length === 0 ? (
        <div className="text-center py-12">
          <Camera className="w-8 h-8 text-foreground/20 mx-auto mb-2" />
          <p className="text-sm text-foreground/40">Nenhuma captura disponível.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 overflow-y-auto max-h-96 pr-1">
            {visible.map(ss => (
              <button key={ss.id} onClick={() => setSelected(ss)} className="group relative rounded-lg overflow-hidden border border-border hover:border-primary transition-colors">
                <img
                  src={ss.file_url}
                  alt={ss.hostname}
                  loading="lazy"
                  className="w-full h-20 object-cover bg-secondary/30"
                />
                <div className="absolute bottom-0 left-0 right-0 bg-foreground/60 backdrop-blur-sm px-2 py-1">
                  <p className="text-[10px] text-white truncate">{ss.hostname}</p>
                  <p className="text-[9px] text-white/70">{ss.captured_at ? formatDateTime(ss.captured_at) : ""}</p>
                </div>
              </button>
            ))}
          </div>
          {visibleCount < sorted.length && (
            <button
              onClick={() => setVisibleCount(c => c + 12)}
              className="mt-3 py-2 text-xs font-semibold text-primary hover:bg-primary/5 rounded-md border border-border transition-colors shrink-0"
            >
              Ver mais ({sorted.length - visibleCount} restantes)
            </button>
          )}
        </>
      )}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/70 backdrop-blur-sm p-4" onClick={() => setSelected(null)}>
          <div className="relative max-w-4xl" onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelected(null)} className="absolute -top-10 right-0 text-white hover:text-primary">
              <X className="w-6 h-6" />
            </button>
            <img src={selected.file_url} alt={selected.hostname} className="max-w-full max-h-[75vh] rounded-lg shadow-xl" />
            <div className="mt-2 text-white text-sm">
              <p><strong>{selected.hostname}</strong> — {selected.username}</p>
              <p className="text-white/70">{selected.captured_at ? formatDateTime(selected.captured_at) : ""}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}