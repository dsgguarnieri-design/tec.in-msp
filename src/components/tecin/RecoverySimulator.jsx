import React, { useState, useMemo } from "react";
import { Gauge, Clock, Zap, TrendingDown, HardDrive } from "lucide-react";

export default function RecoverySimulator() {
  const [dataVolume, setDataVolume] = useState(5);

  const cloudSpeedTBh = 0.45;
  const tradSpeedTBh = 0.05;

  const cloudHours = useMemo(() => dataVolume / cloudSpeedTBh, [dataVolume]);
  const tradHours = useMemo(() => dataVolume / tradSpeedTBh, [dataVolume]);

  const formatTime = (hours) => {
    if (hours < 1) return `${Math.round(hours * 60)} min`;
    if (hours < 24) return `${hours.toFixed(1)} h`;
    const days = hours / 24;
    return `${days.toFixed(1)} dias`;
  };

  const cloudBarPct = Math.min((cloudHours / tradHours) * 100, 100);
  const tradBarPct = 100;
  const sliderPct = (dataVolume / 50) * 100;

  return (
    <section id="recuperacao" className="relative py-16 overflow-hidden bg-white">
      <div className="absolute inset-0 grid-bg-light opacity-40" />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // SIMULAÇÃO DE RECUPERAÇÃO
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight leading-tight text-foreground">
            Quanto tempo até
            <span className="text-primary"> voltar a operar?</span>
          </h2>
          <p className="mt-4 text-lg text-foreground/60">
            Arraste o seletor para obter uma estimativa ilustrativa. O tempo real depende da conexão, do provedor, do volume e do tipo de restauração.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-border p-6 sm:p-8 max-w-4xl mx-auto shadow-sm">
          {/* Slider control */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-4">
              <label className="flex items-center gap-2 text-sm font-semibold text-foreground/60">
                <HardDrive className="w-4 h-4 text-primary" />
                Volume total de dados
              </label>
              <div className="flex items-baseline gap-1">
                <span className="font-mono-tech text-3xl font-bold text-foreground">{dataVolume}</span>
                <span className="font-mono-tech text-sm text-foreground/50">TB</span>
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
                  [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary
                  [&::-webkit-slider-thumb]:shadow-[0_0_15px_hsla(7,80%,56%,0.4)]
                  [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white
                  [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full
                  [&::-moz-range-thumb]:bg-primary [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:cursor-pointer"
                style={{
                  background: `linear-gradient(to right, hsl(var(--primary)) ${sliderPct}%, hsl(var(--border)) ${sliderPct}%)`,
                }}
              />
              <div className="flex justify-between mt-2 font-mono-tech text-xs text-foreground/50">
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
                  <Zap className="w-4 h-4 text-primary" />
                  <span className="text-sm font-semibold text-foreground">TEC.IN MSP · Point-in-Time Restore</span>
                </div>
                <span className="font-mono-tech text-lg font-bold text-primary">
                  {formatTime(cloudHours)}
                </span>
              </div>
              <div className="h-6 rounded-full bg-secondary border border-border overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary/60 to-primary transition-all duration-500 ease-out flex items-center justify-end pr-3"
                  style={{ width: `${cloudBarPct}%` }}
                >
                  <span className="font-mono-tech text-xs text-white font-bold">
                    {dataVolume > 3 ? "ATIVO" : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Traditional Recovery */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-foreground/50" />
                  <span className="text-sm font-semibold text-foreground/50">
                    Método tradicional · Hardware físico
                  </span>
                </div>
                <span className="font-mono-tech text-lg font-bold text-foreground/50">
                  {formatTime(tradHours)}
                </span>
              </div>
              <div className="h-6 rounded-full bg-secondary border border-border overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-foreground/30 to-foreground/50 transition-all duration-500 ease-out"
                  style={{ width: `${tradBarPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Stats summary */}
          <div className="grid grid-cols-3 gap-4 mt-6 pt-6 border-t border-border">
            <div className="text-center">
              <TrendingDown className="w-5 h-5 text-primary mx-auto mb-2" />
              <div className="font-mono-tech text-2xl font-bold text-foreground">
                {Math.round(tradHours / cloudHours)}x
              </div>
              <div className="text-xs text-foreground/50 mt-1">mais rápido</div>
            </div>
            <div className="text-center">
              <Gauge className="w-5 h-5 text-primary mx-auto mb-2" />
              <div className="font-mono-tech text-2xl font-bold text-foreground">Sob contrato</div>
              <div className="text-xs text-foreground/50 mt-1">disponibilidade</div>
            </div>
            <div className="text-center">
              <Clock className="w-5 h-5 text-primary mx-auto mb-2" />
              <div className="font-mono-tech text-2xl font-bold text-foreground">Sob medida</div>
              <div className="text-xs text-foreground/50 mt-1">RTO definido</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}