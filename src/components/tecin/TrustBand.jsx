import React from "react";

const STATS = [
  { value: "99.9%", label: "Disponibilidade garantida" },
  { value: "< 1h", label: "Tempo médio de recuperação" },
  { value: "12+", label: "Plataformas suportadas" },
  { value: "3x", label: "Cópias redundantes" },
];

export default function TrustBand() {
  return (
    <section className="relative py-14 border-y border-border bg-white overflow-hidden">
      <div className="absolute inset-0 grid-bg-light opacity-30" />
      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
          {STATS.map((stat, idx) => (
            <div key={stat.label} className="text-center lg:text-left">
              <div className="font-mono-tech text-3xl sm:text-4xl font-bold text-primary">
                {stat.value}
              </div>
              <div className="text-sm text-foreground/60 mt-1">{stat.label}</div>
              {idx < STATS.length - 1 && (
                <div className="hidden lg:block absolute" />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}