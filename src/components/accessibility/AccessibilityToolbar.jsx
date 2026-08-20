import { useEffect, useState } from "react";
import { Accessibility, Check, Eye, Minus, RotateCcw, Type } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const STORAGE_KEY = "sentix_accessibility_preferences";
const DEFAULTS = { highContrast: false, reduceMotion: false, fontScale: 100 };

function readPreferences() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") };
  } catch {
    return DEFAULTS;
  }
}

export default function AccessibilityToolbar() {
  const [preferences, setPreferences] = useState(readPreferences);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("a11y-high-contrast", preferences.highContrast);
    root.classList.toggle("a11y-reduce-motion", preferences.reduceMotion);
    root.style.setProperty("--a11y-font-scale", String(preferences.fontScale / 100));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  }, [preferences]);

  const update = (values) => setPreferences((current) => ({ ...current, ...values }));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="fixed bottom-20 left-3 z-[70] inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-primary shadow-lg transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          aria-label="Abrir recursos de acessibilidade"
          title="Acessibilidade"
        >
          <Accessibility className="h-5 w-5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-80" aria-label="Recursos de acessibilidade">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Accessibility className="h-5 w-5 text-primary" aria-hidden="true" />
            Acessibilidade
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">Ajustes salvos neste navegador.</p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => update({ highContrast: !preferences.highContrast })}
            aria-pressed={preferences.highContrast}
            className="flex min-h-11 w-full items-center justify-between rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex items-center gap-2"><Eye className="h-4 w-4" aria-hidden="true" />Alto contraste</span>
            {preferences.highContrast && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => update({ reduceMotion: !preferences.reduceMotion })}
            aria-pressed={preferences.reduceMotion}
            className="flex min-h-11 w-full items-center justify-between rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex items-center gap-2"><Minus className="h-4 w-4" aria-hidden="true" />Reduzir movimentos</span>
            {preferences.reduceMotion && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
          </button>

          <div className="rounded-md border border-border p-3">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="flex items-center gap-2"><Type className="h-4 w-4" aria-hidden="true" />Tamanho do texto</span>
              <output aria-live="polite" className="font-semibold">{preferences.fontScale}%</output>
            </div>
            <input
              type="range"
              min="100"
              max="130"
              step="10"
              value={preferences.fontScale}
              onChange={(event) => update({ fontScale: Number(event.target.value) })}
              className="w-full accent-primary"
              aria-label="Tamanho do texto"
            />
          </div>

          <button
            type="button"
            onClick={() => setPreferences(DEFAULTS)}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />Restaurar padrão
          </button>
          <a href="/acessibilidade" className="block rounded-md py-2 text-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
            Declaração de acessibilidade
          </a>
        </div>
      </PopoverContent>
    </Popover>
  );
}
