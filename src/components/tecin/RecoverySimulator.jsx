import React, { useState, useMemo } from "react";
import { Gauge, Clock, Zap, TrendingDown, HardDrive } from "lucide-react";

export default function RecoverySimulator() {
  const [dataVolume, setDataVolume] = useState(5); // in TB

  // Estimated recovery speeds (simplified model)
  // MSP360 cloud restore ~ 1 Gbps effective = ~0.125 TB/h = ~125 GB/h
  // Traditional hardware restore ~ 0.1 Gbps = ~0.0125 TB/h
  const cloudSpeedTBh = 0.45; // ~450 GB/h effective throughput
  const tradSpeedTBh = 0.05;

  const cloudHours = useMemo(() => dataVolume / cloudSpeedTBh, [dataVolume]);
  const tradHours = useMemo(() => dataVolume / tradSpeedTBh, [dataVolume]);

  const formatTime = (hours) => {
    if (hours < 1) return `${Math.round(hours * 60)} min`;
    if (hours < 24) return `${hours.toFixed(1)} h`;
    const days = hours / 24;
    return `${days.toFixed(1)} dias`;
  };

  // Bar widths (capped at 100% for display, trad scaled down)
  const cloudBarPct = Math.min((cloudHours / tradHours) * 100, 100);
  const tradBarPct = 100;

  const sliderPct = (dataVolume / 50) * 100;

  return (
    <section id="recuperacao" className="relative py-28 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-obsidian-light/30 to-transparent" />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="font-mono-tech text-xs text-signal tracking-widest mb-4">
            // SIMULAÇÃO DE RECUPERAÇÃO
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight leading-tight">
            Quanto tempo até
            <span className="text-signal"> voltar a operar?</span>
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Arraste o seletor para simular o tempo de recuperação point-in-time
            da TEC.IN MSP versus métodos tradicionais.
          </p>
        </div>

        <div className="glass-gauge rounded-2xl p-8 sm:p-10 max-w-4xl mx-auto">
          {/* Slider control */}
          <div className="mb-10">
            <div className="flex items-center justify-between mb-4">
              <label className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <HardDrive className="w-4 h-4 text-signal" />
                Volume total de dados
              </label>
              <div className="flex items-baseline gap-1">
                <span className="font-mono-tech text-3xl font-bold text-foreground">{dataVolume}</span>
                <span className="font-mono-tech text-sm text-muted-foreground">TB</span>
              </div>
            </div>

            <div className="relative">
              <input
                type="range"
                min="1"
                max="50"
                value={dataVolume}
                onChange={(e) => setDataVolume(parseInt(e.target.value))}
                className="w-full h-2 rounded-full appearance-none cursor-pointer bg-border
                  [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5
                  [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-signal
                  [&::-webkit-slider-thumb]:shadow-[0_0_15px_hsla(217,91%,60%,0.6)]
                  [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white
                  [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full
                  [&::-moz-range-thumb]:bg-signal [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:cursor-pointer"
                style={{
                  background: `linear-gradient(to right, hsl(var(--signal)) ${sliderPct}%, hsl(var(--border)) ${sliderPct}%)`,
                }}
              />
              <div className="flex justify-between mt-2 font-mono-tech text-xs text-muted-foreground">
                <span>1 TB</span>
                <span>50 TB</span>
              </div>
            </div>
          </div>

          {/* Recovery comparison */}
          <div className="space-y-6">
            {/* TEC.IN MSP Recovery */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-cyber-mint" />
                  <span className="text-sm font-semibold">TEC.IN MSP · Point-in-Time Restore</span>
                </div>
                <span className="font-mono-tech text-lg font-bold text-cyber-mint">
                  {formatTime(cloudHours)}
                </span>
              </div>
              <div className="h-6 rounded-full bg-obsidian-light/60 border border-border overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyber-mint/60 to-cyber-mint transition-all duration-500 ease-out flex items-center justify-end pr-3"
                  style={{ width: `${cloudBarPct}%` }}
                >
                  <span className="font-mono-tech text-xs text-obsidian font-bold">
                    {dataVolume > 3 ? "ATIVO" : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Traditional Recovery */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm font-semibold text-muted-foreground">
                    Método tradicional · Hardware físico
                  </span>
                </div>
                <span className="font-mono-tech text-lg font-bold text-muted-foreground">
                  {formatTime(tradHours)}
                </span>
              </div>
              <div className="h-6 rounded-full bg-obsidian-light/60 border border-border overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-destructive/40 to-destructive/60 transition-all duration-500 ease-out"
                  style={{ width: `${tradBarPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Stats summary */}
          <div className="grid grid-cols-3 gap-4 mt-10 pt-8 border-t border-border">
            <div className="text-center">
              <TrendingDown className="w-5 h-5 text-cyber-mint mx-auto mb-2" />
              <div className="font-mono-tech text-2xl font-bold text-foreground">
                {Math.round(tradHours / cloudHours)}x
              </div>
              <div className="text-xs text-muted-foreground mt-1">mais rápido</div>
            </div>
            <div className="text-center">
              <Gauge className="w-5 h-5 text-signal mx-auto mb-2" />
              <div className="font-mono-tech text-2xl font-bold text-foreground">99.9%</div>
              <div className="text-xs text-muted-foreground mt-1">disponibilidade</div>
            </div>
            <div className="text-center">
              <Clock className="w-5 h-5 text-signal mx-auto mb-2" />
              <div className="font-mono-tech text-2xl font-bold text-foreground">&lt; 1h</div>
              <div className="text-xs text-muted-foreground mt-1">RTO médio</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}