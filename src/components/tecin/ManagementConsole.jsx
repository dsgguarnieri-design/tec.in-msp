import React from "react";
import {
  LayoutDashboard,
  Users,
  HardDrive,
  Cloud,
  Activity,
  FileBarChart,
  BellRing,
  Settings,
  CheckCircle2,
  TrendingUp,
} from "lucide-react";

const SIDEBAR_ITEMS = [
  { icon: LayoutDashboard, label: "Visão geral", active: true },
  { icon: Users, label: "Clientes" },
  { icon: HardDrive, label: "Dispositivos" },
  { icon: Cloud, label: "Backups" },
  { icon: Activity, label: "Atividades" },
  { icon: FileBarChart, label: "Relatórios" },
  { icon: BellRing, label: "Alertas" },
  { icon: Settings, label: "Configurações" },
];

const METRICS = [
  { label: "Clientes", value: "1.250", icon: Users },
  { label: "Dispositivos", value: "3.560", icon: HardDrive },
  { label: "Dados protegidos", value: "256 TB", icon: Cloud },
  { label: "Sucesso dos backups", value: "98,7%", icon: CheckCircle2 },
];

const JOBS = [
  { job: "Backup Microsoft 365", type: "Incremental", status: "Sucesso", size: "120 GB", date: "Hoje, 08:45" },
  { job: "Backup Servidor", type: "Completo", status: "Sucesso", size: "1,2 TB", date: "Hoje, 07:10" },
  { job: "Backup VMware", type: "Incremental", status: "Sucesso", size: "500 GB", date: "Ontem, 23:16" },
  { job: "Backup Banco de Dados", type: "Completo", status: "Sucesso", size: "300 GB", date: "Ontem, 18:05" },
];

export default function ManagementConsole() {
  return (
    <section id="gerenciamento" className="relative py-28 overflow-hidden bg-foreground text-white">
      <div className="absolute inset-0 opacity-5"
        style={{
          backgroundImage: `linear-gradient(hsla(0,0%,100%,0.08) 1px, transparent 1px), linear-gradient(90deg, hsla(0,0%,100%,0.08) 1px, transparent 1px)`,
          backgroundSize: "48px 48px",
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // PLATAFORMA UNIFICADA
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight leading-tight">
            Gerencie tudo de
            <span className="text-primary"> um único console</span>.
          </h2>
          <p className="mt-4 text-lg text-white/60">
            Uma plataforma para administrar, proteger e recuperar dados de todos os seus clientes com eficiência.
          </p>
        </div>

        {/* Dashboard mockup */}
        <div className="bg-white text-foreground rounded-2xl border border-white/10 shadow-2xl overflow-hidden">
          {/* Browser bar */}
          <div className="flex items-center gap-2 px-4 py-3 bg-secondary border-b border-border">
            <div className="flex gap-1.5">
              <span className="w-3 h-3 rounded-full bg-red-400" />
              <span className="w-3 h-3 rounded-full bg-yellow-400" />
              <span className="w-3 h-3 rounded-full bg-green-400" />
            </div>
            <div className="flex-1 mx-4">
              <div className="bg-white rounded-md px-3 py-1 font-mono-tech text-xs text-foreground/40 border border-border">
                console.tecinmsp.com.br/visao-geral
              </div>
            </div>
          </div>

          {/* Dashboard content */}
          <div className="flex">
            {/* Sidebar */}
            <div className="hidden md:flex flex-col w-56 border-r border-border bg-secondary/40 p-4 min-h-[480px]">
              <div className="flex items-center gap-2 mb-8 px-2">
                <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                  <Cloud className="w-4 h-4 text-white" />
                </div>
                <span className="font-heading font-bold text-sm text-foreground">TEC.IN Console</span>
              </div>
              {SIDEBAR_ITEMS.map((item) => (
                <div
                  key={item.label}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm mb-1 transition-colors ${
                    item.active
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-foreground/50 hover:text-foreground hover:bg-secondary"
                  }`}
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </div>
              ))}
            </div>

            {/* Main content */}
            <div className="flex-1 p-6">
              {/* Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {METRICS.map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-border bg-secondary/30 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <metric.icon className="w-4 h-4 text-primary" />
                      <TrendingUp className="w-3 h-3 text-green-500" />
                    </div>
                    <div className="text-2xl font-heading font-bold text-foreground">{metric.value}</div>
                    <div className="font-mono-tech text-xs text-foreground/50">{metric.label}</div>
                  </div>
                ))}
              </div>

              {/* Success bar */}
              <div className="rounded-xl border border-border bg-secondary/30 p-4 mb-6">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-foreground">Status dos jobs (30 dias)</span>
                  <span className="font-mono-tech text-xs text-foreground/50">3.412 jobs</span>
                </div>
                <div className="flex gap-1 h-3 rounded-full overflow-hidden">
                  <div className="bg-green-500" style={{ width: "98.7%" }} />
                  <div className="bg-yellow-400" style={{ width: "0.9%" }} />
                  <div className="bg-red-500" style={{ width: "0.4%" }} />
                </div>
                <div className="flex items-center gap-4 mt-2">
                  <span className="flex items-center gap-1.5 text-xs text-foreground/50">
                    <span className="w-2 h-2 rounded-full bg-green-500" /> Sucesso
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-foreground/50">
                    <span className="w-2 h-2 rounded-full bg-yellow-400" /> Avisos
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-foreground/50">
                    <span className="w-2 h-2 rounded-full bg-red-500" /> Falhas
                  </span>
                </div>
              </div>

              {/* Jobs table */}
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="px-4 py-3 bg-secondary/40 border-b border-border">
                  <span className="text-sm font-semibold text-foreground">Últimos jobs</span>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left px-4 py-2 font-medium text-foreground/50 font-mono-tech text-xs">Job</th>
                      <th className="text-left px-4 py-2 font-medium text-foreground/50 font-mono-tech text-xs hidden sm:table-cell">Tipo</th>
                      <th className="text-left px-4 py-2 font-medium text-foreground/50 font-mono-tech text-xs">Status</th>
                      <th className="text-left px-4 py-2 font-medium text-foreground/50 font-mono-tech text-xs hidden md:table-cell">Tamanho</th>
                      <th className="text-left px-4 py-2 font-medium text-foreground/50 font-mono-tech text-xs hidden lg:table-cell">Data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {JOBS.map((job, idx) => (
                      <tr key={idx} className="border-b border-border last:border-0 hover:bg-secondary/20">
                        <td className="px-4 py-3 text-foreground/80">{job.job}</td>
                        <td className="px-4 py-3 text-foreground/50 hidden sm:table-cell">{job.type}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                            <span className="text-green-600">{job.status}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-foreground/60 font-mono-tech text-xs hidden md:table-cell">{job.size}</td>
                        <td className="px-4 py-3 text-foreground/50 font-mono-tech text-xs hidden lg:table-cell">{job.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Feature list */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-12">
          {[
            "Console web intuitivo e completo",
            "Automação de backups e políticas",
            "Monitoramento em tempo real",
            "Relatórios e auditoria detalhados",
            "Multi-tenancy para MSPs",
            "APIs e integrações",
            "Marca própria (white-label)",
            "Alertas proativos 24/7",
          ].map((feature) => (
            <div key={feature} className="flex items-center gap-3 text-white/70">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              <span className="text-sm">{feature}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}