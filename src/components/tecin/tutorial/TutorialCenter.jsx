import React from "react";
import { BookOpen, CheckCircle2, Play, RotateCcw, X } from "lucide-react";

export default function TutorialCenter({ open, tours, completed, roleLabel, firstVisit, onStart, onReset, onClose }) {
  if (!open) return null;
  const completedCount = tours.filter((tour) => completed.includes(tour.id)).length;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-foreground/45 px-4 backdrop-blur-sm" onClick={onClose}>
      <section className="max-h-[88vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-background shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <div className="flex gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><BookOpen className="h-5 w-5" /></div>
            <div><h2 className="text-xl font-bold text-foreground">{firstVisit ? "Bem-vindo ao SENTIX" : "Ajuda e Tutoriais"}</h2><p className="mt-1 text-sm text-foreground/55">Conteúdo personalizado para o perfil {roleLabel}.</p></div>
          </div>
          <button type="button" onClick={onClose} className="rounded-md p-2 text-foreground/40 hover:bg-secondary hover:text-foreground" aria-label="Fechar"><X className="h-5 w-5" /></button>
        </header>
        <div className="max-h-[65vh] overflow-y-auto p-6">
          {firstVisit && <div className="mb-5 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm leading-6 text-foreground/70">Este guia apresenta somente as funções liberadas para sua conta. Você pode pular agora e iniciá-lo depois pelo botão de ajuda.</div>}
          <div className="mb-5 flex items-center justify-between gap-4 rounded-xl bg-secondary/60 px-4 py-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-foreground/45">Seu progresso</p><p className="mt-0.5 text-sm font-bold text-foreground">{completedCount} de {tours.length} tutoriais concluídos</p></div><div className="h-2 w-36 overflow-hidden rounded-full bg-background"><div className="h-full rounded-full bg-primary" style={{ width: `${tours.length ? (completedCount / tours.length) * 100 : 0}%` }} /></div></div>
          <div className="grid gap-3 sm:grid-cols-2">
            {tours.map((tour) => {
              const done = completed.includes(tour.id);
              return <button type="button" key={tour.id} onClick={() => onStart(tour)} className="group rounded-xl border border-border p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md"><div className="flex items-start justify-between gap-3"><span className={`flex h-9 w-9 items-center justify-center rounded-lg ${done ? "bg-green-100 text-green-700" : "bg-primary/10 text-primary"}`}>{done ? <CheckCircle2 className="h-5 w-5" /> : <Play className="h-4 w-4" />}</span><span className="text-xs font-semibold text-foreground/40">{tour.duration}</span></div><h3 className="mt-3 text-sm font-bold text-foreground group-hover:text-primary">{tour.title}</h3><p className="mt-1 text-xs leading-5 text-foreground/55">{tour.description}</p></button>;
            })}
          </div>
        </div>
        <footer className="flex items-center justify-between border-t border-border px-6 py-4"><button type="button" onClick={onReset} className="inline-flex items-center gap-2 text-xs font-semibold text-foreground/50 hover:text-primary"><RotateCcw className="h-4 w-4" />Reiniciar progresso</button><button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold text-foreground/65 hover:bg-secondary">Fechar</button></footer>
      </section>
    </div>
  );
}
