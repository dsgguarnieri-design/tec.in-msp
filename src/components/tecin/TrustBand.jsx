import React from "react";

const STATS = [
  { value: "Por contrato", label: "Disponibilidade definida por serviço" },
  { value: "Sob medida", label: "Objetivo de recuperação" },
  { value: "12+", label: "Plataformas suportadas" },
  { value: "Redundante", label: "Cópias conforme a política contratada" },
];

export default function TrustBand() {
  return (
    <section className="relative py-10 border-y border-border bg-card overflow-hidden">
      <div className="absolute inset-0 grid-bg-light opacity-30" />
      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-0 lg:divide-x lg:divide-border">
          {STATS.map((stat) => (
            <div key={stat.label} className="text-center">
              <div className="font-mono-tech text-3xl sm:text-4xl font-bold text-primary">
                {stat.value}
              </div>
              <div className="text-sm text-foreground/60 mt-1">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}