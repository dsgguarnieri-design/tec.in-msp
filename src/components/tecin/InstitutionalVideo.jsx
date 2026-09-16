import React, { useRef, useState } from "react";
import { Play } from "lucide-react";

const VIDEO_URL =
  "https://media.base44.com/videos/public/6a4bce411a4d574894ff6f46/e574dd38e_TECIN-Institucional-Google-Ads-30s-com-musica.mp4";

export default function InstitutionalVideo() {
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef(null);

  const handlePlay = () => {
    setPlaying(true);
    requestAnimationFrame(() => {
      videoRef.current?.play().catch(() => {});
    });
  };

  return (
    <section className="relative py-12 overflow-hidden">
      <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-3">
          // VÍDEO INSTITUCIONAL
        </div>
        <h2 className="text-3xl sm:text-4xl font-heading font-bold mb-3 text-foreground">
          A TEC.IN em 30 segundos.
        </h2>
        <p className="text-sm text-foreground/60 mb-8 max-w-xl mx-auto">
          Cloud, backup e monitoramento com IA — em resumo.
        </p>

        <div className="relative aspect-video rounded-2xl border border-border overflow-hidden shadow-sm">
          {playing ? (
            <video
              ref={videoRef}
              src={VIDEO_URL}
              controls
              playsInline
              preload="metadata"
              className="w-full h-full bg-black"
              aria-label="Vídeo institucional TEC.IN MSP"
            >
              Seu navegador não suporta reprodução de vídeo.
            </video>
          ) : (
            <button
              type="button"
              onClick={handlePlay}
              className="group w-full h-full flex flex-col items-center justify-center gap-4 bg-foreground relative"
              aria-label="Assistir ao vídeo institucional da TEC.IN MSP"
            >
              <span className="absolute inset-0 grid-bg-light opacity-60" aria-hidden="true" />
              <span className="relative w-16 h-16 rounded-full bg-primary flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
                <Play className="w-7 h-7 text-white ml-1" fill="currentColor" />
              </span>
              <span className="relative text-sm font-semibold text-white/90 tracking-wide">
                Assistir ao vídeo
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}