import React, { useRef, useState } from "react";
import { Play } from "lucide-react";

const VIDEO_URL =
  "https://media.base44.com/videos/public/6a4bce411a4d574894ff6f46/e574dd38e_TECIN-Institucional-Google-Ads-30s-com-musica.mp4";
const POSTER_URL =
  "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/3f45df6e2_generated_image.png";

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
    <div className="relative aspect-video rounded-xl border border-border overflow-hidden shadow-lg shadow-foreground/10">
      {playing ? (
        <video
          ref={videoRef}
          src={VIDEO_URL}
          controls
          playsInline
          preload="metadata"
          poster={POSTER_URL}
          className="w-full h-full bg-black"
          aria-label="Vídeo institucional TEC.IN MSP"
        >
          Seu navegador não suporta reprodução de vídeo.
        </video>
      ) : (
        <button
          type="button"
          onClick={handlePlay}
          className="group relative block w-full h-full"
          aria-label="Assistir ao vídeo institucional da TEC.IN MSP"
        >
          <img
            src={POSTER_URL}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <span
            className="absolute inset-0 bg-gradient-to-t from-foreground/70 via-transparent to-foreground/10"
            aria-hidden="true"
          />
          <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <span className="w-12 h-12 rounded-full bg-primary flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
              <Play className="w-5 h-5 text-white ml-0.5" fill="currentColor" />
            </span>
          </span>
          <span className="absolute bottom-2.5 left-4 text-xs font-semibold text-white/95 tracking-wide">
            TEC.IN em 30 segundos
          </span>
        </button>
      )}
    </div>
  );
}