import React, { useState } from "react";
import { formatDateTime } from "@/utils/formatDate";
import { Camera, X } from "lucide-react";

export default function ScreenshotGallery({ screenshots }) {
  const [selected, setSelected] = useState(null);

  return (
    <div className="bg-white rounded-xl border border-border p-4 flex flex-col">
      <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider mb-4 shrink-0">Capturas de Tela</h3>
      {screenshots.length === 0 ? (
        <div className="text-center py-12">
          <Camera className="w-8 h-8 text-foreground/20 mx-auto mb-2" />
          <p className="text-sm text-foreground/40">Nenhuma captura disponível.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 overflow-y-auto max-h-96">
          {screenshots.map(ss => (
            <button key={ss.id} onClick={() => setSelected(ss)} className="group relative rounded-lg overflow-hidden border border-border hover:border-primary transition-colors">
              <img src={ss.file_url} alt={ss.hostname} className="w-full h-20 object-cover" />
              <div className="absolute bottom-0 left-0 right-0 bg-foreground/60 backdrop-blur-sm px-2 py-1">
                <p className="text-[10px] text-white truncate">{ss.hostname}</p>
                <p className="text-[9px] text-white/70">{ss.captured_at ? formatDateTime(ss.captured_at) : ""}</p>
              </div>
            </button>
          ))}
        </div>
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