import React from "react";
import { BadgeCheck, Linkedin } from "lucide-react";

const CERTS = [
  "Microsoft Certified: Azure Administrator Associate (AZ-104)",
  "Microsoft Certified: Azure Fundamentals (AZ-900)",
];

export default function LeadershipSection() {
  return (
    <section className="relative py-12 overflow-hidden bg-background">
      <div className="max-w-3xl mx-auto px-6">
        <div className="font-mono-tech text-xs text-primary tracking-widest mb-3">
          // LIDERANÇA
        </div>

        <div className="bg-card rounded-xl border border-border p-8 hover:border-primary/30 hover:shadow-md transition-all">
          <h2 className="text-2xl font-heading font-bold text-foreground">
            Douglas Guarnieri
          </h2>
          <div className="font-mono-tech text-xs text-primary/70 tracking-wider mt-1">
            Founder | Cloud &amp; Infrastructure Solutions
          </div>
          <div className="text-xs text-foreground/50 tracking-wide mt-1 mb-4">
            Microsoft Azure | Microsoft 365 | Cloud Infrastructure | IT Management
          </div>

          <p className="text-sm text-foreground/60 leading-relaxed mb-6">
            Mais de 17 anos em infraestrutura Microsoft, com atuação em redes, servidores,
            Microsoft 365, backup corporativo e continuidade de negócio. Coordena os projetos da
            TEC.IN e a evolução do Sentix AI.
          </p>

          <ul className="space-y-2 mb-7">
            {CERTS.map((cert) => (
              <li key={cert} className="flex items-start gap-2 text-sm text-foreground/70">
                <BadgeCheck className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                {cert}
              </li>
            ))}
          </ul>

          <a
            href="https://www.linkedin.com/in/douglas-guarnieri/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            <Linkedin className="w-4 h-4" />
            Perfil no LinkedIn
          </a>
        </div>
      </div>
    </section>
  );
}