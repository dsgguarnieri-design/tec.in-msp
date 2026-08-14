import React, { useMemo, useState } from "react";
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, Play, RotateCcw, Search, ShieldCheck, X } from "lucide-react";

export default function TutorialCenter({ open, tours, completed, roleLabel, firstVisit, onStart, onReset, onClose }) {
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const filteredTours = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return tours;
    return tours.filter((tour) => [tour.title, tour.description, tour.access, ...(tour.details || [])].join(" ").toLowerCase().includes(query));
  }, [search, tours]);

  if (!open) return null;
  const completedCount = tours.filter((tour) => completed.includes(tour.id)).length;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden bg-foreground/45 p-2 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <section className="flex h-[calc(100dvh-1rem)] max-h-[900px] min-h-0 w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl sm:h-[90dvh]" onClick={(event) => event.stopPropagation()}>
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><BookOpen className="h-5 w-5" /></div>
            <div>
              <h2 className="text-xl font-bold text-foreground">{firstVisit ? "Bem-vindo ao SENTIX" : "Central de Ajuda e Tutoriais"}</h2>
              <p className="mt-1 text-sm text-foreground/55">Guia personalizado para o perfil {roleLabel} e suas permissões atuais.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-2 text-foreground/40 hover:bg-secondary hover:text-foreground" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {firstVisit && (
            <div className="mb-5 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm leading-6 text-foreground/70">
              Este guia mostra somente os recursos liberados para sua conta. Você pode consultar a explicação escrita ou iniciar um passo a passo visual dentro do sistema.
            </div>
          )}

          <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="relative block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/35" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar patrimônio, chamados, cofre, agenda..." className="h-11 w-full rounded-xl border border-input bg-background pl-10 pr-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15" />
            </label>
            <div className="flex min-w-[230px] items-center justify-between gap-4 rounded-xl bg-secondary/60 px-4 py-2.5">
              <div><p className="text-[10px] font-semibold uppercase tracking-wide text-foreground/45">Progresso</p><p className="text-sm font-bold text-foreground">{completedCount} de {tours.length}</p></div>
              <div className="h-2 w-28 overflow-hidden rounded-full bg-background"><div className="h-full rounded-full bg-primary" style={{ width: `${tours.length ? (completedCount / tours.length) * 100 : 0}%` }} /></div>
            </div>
          </div>

          <div className="space-y-3">
            {filteredTours.map((tour) => {
              const done = completed.includes(tour.id);
              const expanded = expandedId === tour.id;
              return (
                <article key={tour.id} className={`overflow-hidden rounded-xl border transition ${expanded ? "border-primary/35 shadow-sm" : "border-border"}`}>
                  <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${done ? "bg-green-100 text-green-700" : "bg-primary/10 text-primary"}`}>{done ? <CheckCircle2 className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-sm font-bold text-foreground">{tour.title}</h3><span className="text-xs font-semibold text-foreground/40">{tour.duration}</span></div>
                      <p className="mt-1 text-xs leading-5 text-foreground/55">{tour.description}</p>
                      {tour.access && <div className="mt-2 flex items-start gap-2 rounded-lg bg-secondary/50 px-3 py-2 text-xs leading-5 text-foreground/65"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span><strong>Acesso:</strong> {tour.access}</span></div>}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button type="button" onClick={() => setExpandedId(expanded ? null : tour.id)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground/60 hover:bg-secondary">
                        {expanded ? <><ChevronUp className="h-4 w-4" />Recolher</> : <><ChevronDown className="h-4 w-4" />Ver guia</>}
                      </button>
                      <button type="button" onClick={() => onStart(tour)} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white hover:bg-primary/90"><Play className="h-3.5 w-3.5" />Iniciar tour</button>
                    </div>
                  </div>
                  {expanded && (
                    <div className="border-t border-border bg-secondary/20 px-4 py-4 sm:pl-[4.5rem] sm:pr-6">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-foreground/50">O que você precisa saber</h4>
                      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                        {(tour.details || []).map((detail, index) => <li key={`${tour.id}-${index}`} className="flex gap-2 text-xs leading-5 text-foreground/65"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{detail}</li>)}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
            {filteredTours.length === 0 && <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-foreground/45">Nenhum tópico encontrado para “{search}”.</div>}
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-between border-t border-border px-4 py-3 sm:px-6 sm:py-4">
          <button type="button" onClick={onReset} className="inline-flex items-center gap-2 text-xs font-semibold text-foreground/50 hover:text-primary"><RotateCcw className="h-4 w-4" />Reiniciar progresso</button>
          <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground/65 hover:bg-secondary">Fechar</button>
        </footer>
      </section>
    </div>
  );
}
