import React from "react";
import { ArrowRight, ShieldCheck, Cloud, Sparkles } from "lucide-react";
import InstitutionalVideo from "@/components/tecin/InstitutionalVideo";

const HERO_IMG = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/37dd66f35_generated_d7f185ae.png";

export default function HeroClean() {
  return (
    <section id="hero-backup" className="relative overflow-hidden pt-40 sm:pt-44 lg:pt-52 pb-16 sm:pb-20 lg:pb-24 scroll-mt-20">
      <div className="absolute inset-0 bg-gradient-to-br from-white via-white to-secondary/40" />
      <div className="absolute inset-0 grid-bg-light opacity-50" />
      <div
        className="absolute top-0 right-0 w-1/2 h-full opacity-10 bg-cover bg-center"
        style={{ backgroundImage: `url(${HERO_IMG})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-l from-transparent via-transparent to-white" />

      <div className="relative z-10 max-w-7xl mx-auto px-6 w-full">
        <div className="lg:flex lg:items-center lg:gap-12">
        <div className="max-w-3xl lg:flex-1">
      ...
        </div>

          <div className="mt-10 lg:mt-0 lg:w-[360px] xl:w-[420px] shrink-0">
            <InstitutionalVideo />
          </div>
        </div>
      </div>
      </section>
  );
}