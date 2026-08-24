import React from "react";
import { Link } from "react-router-dom";
import {
  Accessibility,
  Activity,
  Archive,
  ArrowRight,
  BellRing,
  Bot,
  CalendarClock,
  CheckCircle2,
  Cpu,
  KeyRound,
  Leaf,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  TicketCheck,
} from "lucide-react";

const SENTIX_LOGO = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/018cc1bde_generated_image.png";

const HIGHLIGHTS = [
  { icon: Cpu, label: "Gestão de ativos", description: "Inventário automático" },
  { icon: Activity, label: "Monitoramento proativo", description: "Alertas antes da parada" },
  { icon: RefreshCcw, label: "Automação de patches", description: "Políticas por empresa" },
  { icon: TicketCheck, label: "Chamados automáticos", description: "Detecção vira atendimento" },
  { icon: CalendarClock, label: "Agenda integrada", description: "SENTIX, Outlook e Google" },
  { icon: Leaf, label: "Patrimônio e TI Verde", description: "Ciclo de vida responsável" },
];

const PREVIEW_ROWS = [
  { icon: Cpu, title: "Inventário sincronizado", detail: "Hardware, software e responsáveis", status: "Atualizado", color: "text-emerald-700 bg-emerald-500/10 dark:text-emerald-300" },
  { icon: RefreshCcw, title: "Políticas de atualização", detail: "Janelas e grupos piloto", status: "Gerenciado", color: "text-blue-700 bg-blue-500/10 dark:text-blue-300" },
  { icon: Bot, title: "Análise proativa do agente", detail: "Condições técnicas transformadas em chamados", status: "Automático", color: "text-violet-700 bg-violet-500/10 dark:text-violet-300" },
];

export default function SentixIntro() {
  return (
    <section className="relative overflow-hidden bg-secondary/20 pb-16 pt-36 sm:pb-20 sm:pt-40">
      <div className="absolute inset-0 grid-bg-light opacity-40" />
      <div className="absolute -right-20 top-16 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
      <div className="absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-foreground/5 blur-3xl" />

      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-6">
        <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span className="font-mono-tech text-[11px] font-semibold tracking-[0.16em] text-primary">SENTIX AI · GESTÃO OPERACIONAL DE TI</span>
            </div>

            <h1 className="max-w-3xl font-heading text-4xl font-bold leading-[1.06] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              Sua TI visível, organizada e <span className="text-primary">pronta para agir</span>.
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-relaxed text-foreground/60 sm:text-lg">
              Ativos, monitoramento, chamados, patches, agenda, patrimônio, TI Verde, segurança, backup e cofre em uma plataforma com controle por empresa e perfil.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/sentix-ia"
                className="liquid-fill relative inline-flex items-center justify-center gap-2 rounded-md bg-primary px-6 py-3.5 font-semibold text-white transition-colors hover:bg-primary/90"
              >
                Conhecer a plataforma <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="https://wa.me/551931991671"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-background/70 px-6 py-3.5 font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                Solicitar demonstração
              </a>
            </div>

            <div className="mt-9 grid max-w-2xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {HIGHLIGHTS.map((highlight) => (
                <div key={highlight.label} className="flex items-center gap-3 rounded-xl border border-border bg-card/70 p-3 backdrop-blur">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <highlight.icon className="h-4 w-4 text-primary" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-foreground">{highlight.label}</div>
                    <div className="truncate text-[10px] text-foreground/45">{highlight.description}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="absolute inset-8 rounded-full bg-primary/10 blur-3xl" />
            <div className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-2xl shadow-foreground/10">
              <div className="flex items-center justify-between gap-4 border-b border-border bg-secondary/30 px-5 py-4">
                <div className="flex items-center gap-3">
                  <img src={SENTIX_LOGO} alt="SENTIX AI" className="h-11 w-auto rounded-lg bg-white p-1" />
                  <div>
                    <div className="font-heading text-sm font-bold text-foreground">Visão da plataforma</div>
                    <div className="text-[10px] text-foreground/40">Prévia ilustrativa, sem dados de clientes</div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online
                </span>
              </div>

              <div className="p-5 sm:p-6">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    [Cpu, "Ativos", "Inventário contínuo", "text-blue-600 bg-blue-500/10"],
                    [Activity, "Monitoramento", "Análise proativa", "text-emerald-600 bg-emerald-500/10"],
                    [RefreshCcw, "Patches", "Implantação gradual", "text-violet-600 bg-violet-500/10"],
                    [TicketCheck, "Chamados", "Abertura automática", "text-primary bg-primary/10"],
                  ].map(([Icon, label, detail, color]) => (
                    <div key={label} className="rounded-xl border border-border bg-background p-3.5">
                      <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${color}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="mt-3 text-xs font-bold text-foreground">{label}</div>
                      <div className="mt-0.5 text-[10px] text-foreground/40">{detail}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <Bot className="h-4 w-4 text-primary" />
                  </span>
                  <div>
                    <div className="text-xs font-bold text-foreground">Do alerta ao chamado, automaticamente</div>
                    <div className="mt-1 text-[10px] leading-relaxed text-foreground/45">Regras configuráveis identificam riscos, evitam ocorrências duplicadas e direcionam a equipe para o que precisa de atenção.</div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    [Archive, "Patrimônio"],
                    [Leaf, "TI Verde"],
                    [Accessibility, "Acessível"],
                  ].map(([Icon, label]) => (
                    <div key={label} className="flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-2 py-2 text-[9px] font-semibold text-foreground/55">
                      <Icon className="h-3.5 w-3.5 text-primary" /> {label}
                    </div>
                  ))}
                </div>

                <div className="mt-3 overflow-hidden rounded-xl border border-border bg-background">
                  <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                    <span className="text-xs font-bold text-foreground">Operação centralizada</span>
                    <ShieldCheck className="h-4 w-4 text-primary" />
                  </div>
                  <div className="divide-y divide-border">
                    {PREVIEW_ROWS.map((row) => (
                      <div key={row.title} className="flex items-center justify-between gap-3 px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary">
                            <row.icon className="h-4 w-4 text-foreground/55" />
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-foreground">{row.title}</div>
                            <div className="truncate text-[10px] text-foreground/40">{row.detail}</div>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold ${row.color}`}>{row.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 grid gap-3 border-t border-border pt-6 sm:grid-cols-3">
          {[
            [CheckCircle2, "Dados separados por empresa"],
            [KeyRound, "Acesso controlado por perfil"],
            [BellRing, "Alertas e ajuda orientada ao perfil"],
          ].map(([Icon, label]) => (
            <div key={label} className="flex items-center justify-center gap-2 text-xs font-semibold text-foreground/55 sm:justify-start">
              <Icon className="h-4 w-4 text-primary" /> {label}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
