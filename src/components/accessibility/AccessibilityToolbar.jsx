import { Accessibility, Check, Eye, Minus, Plus, RotateCcw, Type } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAccessibility } from "@/contexts/AccessibilityContext";

export default function AccessibilityToolbar() {
  const { preferences, updatePreferences, resetPreferences } = useAccessibility();

  const updateFontScale = (fontScale) => updatePreferences({ fontScale });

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
      <PopoverContent
        side="top"
        align="start"
        className="max-h-[calc(100vh-6rem)] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto"
        aria-label="Recursos de acessibilidade"
      >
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
            onClick={() => updatePreferences({ highContrast: !preferences.highContrast })}
            aria-pressed={preferences.highContrast}
            className={`flex min-h-11 w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${preferences.highContrast ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-secondary"}`}
          >
            <span className="flex items-center gap-2"><Eye className="h-4 w-4" aria-hidden="true" />Alto contraste</span>
            <span className="flex items-center gap-1 text-xs font-semibold">
              {preferences.highContrast ? "Ativado" : "Desativado"}
              {preferences.highContrast && <Check className="h-4 w-4" aria-hidden="true" />}
            </span>
          </button>

          <button
            type="button"
            onClick={() => updatePreferences({ reduceMotion: !preferences.reduceMotion })}
            aria-pressed={preferences.reduceMotion}
            className={`flex min-h-11 w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${preferences.reduceMotion ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-secondary"}`}
          >
            <span className="flex items-center gap-2"><Minus className="h-4 w-4" aria-hidden="true" />Reduzir movimentos</span>
            <span className="flex items-center gap-1 text-xs font-semibold">
              {preferences.reduceMotion ? "Ativado" : "Desativado"}
              {preferences.reduceMotion && <Check className="h-4 w-4" aria-hidden="true" />}
            </span>
          </button>

          <div className="rounded-md border border-border p-3">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="flex items-center gap-2"><Type className="h-4 w-4" aria-hidden="true" />Tamanho do texto</span>
              <output aria-live="polite" className="font-semibold">{preferences.fontScale}%</output>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateFontScale(preferences.fontScale - 10)}
                disabled={preferences.fontScale <= 100}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Diminuir tamanho do texto"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                type="range"
                min="100"
                max="200"
                step="10"
                value={preferences.fontScale}
                onChange={(event) => updateFontScale(Number(event.target.value))}
                className="min-w-0 flex-1 accent-primary"
                aria-label="Tamanho do texto, de 100 a 200 por cento"
                aria-valuetext={`${preferences.fontScale}%`}
              />
              <button
                type="button"
                onClick={() => updateFontScale(preferences.fontScale + 10)}
                disabled={preferences.fontScale >= 200}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Aumentar tamanho do texto"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={resetPreferences}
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
