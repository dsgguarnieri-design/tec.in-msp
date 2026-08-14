import React, { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

function getCardPosition(rect) {
  const width = Math.min(380, window.innerWidth - 32);
  const estimatedHeight = 230;
  const below = rect.bottom + 16;
  const top = below + estimatedHeight < window.innerHeight ? below : Math.max(16, rect.top - estimatedHeight - 16);
  const left = Math.min(Math.max(16, rect.left + rect.width / 2 - width / 2), window.innerWidth - width - 16);
  return { top, left, width };
}

export default function TutorialOverlay({ tour, stepIndex, onPrevious, onNext, onClose }) {
  const [rect, setRect] = useState(null);
  const current = tour?.steps?.[stepIndex];

  useLayoutEffect(() => {
    if (!current) return undefined;
    let cancelled = false;
    let attempts = 0;
    const locate = () => {
      if (cancelled) return;
      const element = document.querySelector(current.selector);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
        const nextRect = element.getBoundingClientRect();
        setRect({ top: nextRect.top, left: nextRect.left, width: nextRect.width, height: nextRect.height, bottom: nextRect.bottom });
      } else if (attempts < 50) {
        attempts += 1;
        window.setTimeout(locate, 150);
      } else {
        setRect({ top: 80, left: 16, width: window.innerWidth - 32, height: 80, bottom: 160 });
      }
    };
    const timer = window.setTimeout(locate, 180);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [current?.id, current?.selector]);

  useEffect(() => {
    const refresh = () => {
      const element = current ? document.querySelector(current.selector) : null;
      if (!element) return;
      const value = element.getBoundingClientRect();
      setRect({ top: value.top, left: value.left, width: value.width, height: value.height, bottom: value.bottom });
    };
    window.addEventListener("resize", refresh);
    window.addEventListener("scroll", refresh, true);
    return () => {
      window.removeEventListener("resize", refresh);
      window.removeEventListener("scroll", refresh, true);
    };
  }, [current]);

  if (!tour || !current || !rect) return null;
  const card = getCardPosition(rect);
  const isLast = stepIndex === tour.steps.length - 1;

  return createPortal(
    <div className="fixed inset-0 z-[10000]" role="dialog" aria-modal="true" aria-label={`Tutorial: ${tour.title}`}>
      <div className="absolute rounded-xl border-2 border-primary bg-transparent shadow-[0_0_0_9999px_rgba(15,23,42,0.72)] transition-all duration-300 pointer-events-none" style={{ top: Math.max(6, rect.top - 6), left: Math.max(6, rect.left - 6), width: Math.max(24, rect.width + 12), height: Math.max(24, rect.height + 12) }} />
      <section className="absolute max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-background p-5 shadow-2xl" style={card}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">Passo {stepIndex + 1} de {tour.steps.length}</p>
            <h2 className="mt-1 text-lg font-bold text-foreground">{current.title}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-1.5 text-foreground/45 hover:bg-secondary hover:text-foreground" aria-label="Fechar tutorial"><X className="h-4 w-4" /></button>
        </div>
        <p className="mt-3 text-sm leading-6 text-foreground/65">{current.description}</p>
        <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${((stepIndex + 1) / tour.steps.length) * 100}%` }} /></div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <button type="button" onClick={onPrevious} disabled={stepIndex === 0} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold text-foreground/60 hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-30"><ChevronLeft className="h-4 w-4" />Anterior</button>
          <button type="button" onClick={onNext} className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary/90">{isLast ? "Concluir" : "Próximo"}{!isLast && <ChevronRight className="h-4 w-4" />}</button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
