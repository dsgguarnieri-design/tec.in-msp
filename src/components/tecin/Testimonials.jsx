import React from "react";
import { Quote, Star } from "lucide-react";

const TESTIMONIALS = [
  {
    quote: "Depois que a TEC.IN MSP assumiu nosso backup, nunca mais perdemos dados. A recuperação foi instantânea no dia que sofremos um ataque de ransomware.",
    author: "Dr. Ricardo Mendes",
    role: "Diretor · Clínica Vitalis",
  },
  {
    quote: "O suporte é impecável. Qualquer problema é resolvido em minutos. Recomendo para qualquer escritório que leva segurança a sério.",
    author: "Adv. Patricia Souza",
    role: "Sócia · Souza & Associados",
  },
  {
    quote: "Migramos toda nossa infraestrutura para a TEC.IN. Hoje temos monitoramento 24/7 e tranquilidade para focar no negócio.",
    author: "Carlos Eduardo Lima",
    role: "CEO · Lima Indústria Metalúrgica",
  },
];

export default function Testimonials() {
  return (
    <section className="relative py-16 overflow-hidden bg-white">
      <div className="absolute inset-0 grid-bg-light opacity-30" />
      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <div className="font-mono-tech text-xs text-primary tracking-widest mb-4">
            // DEPOIMENTOS
          </div>
          <h2 className="text-4xl sm:text-5xl font-heading font-bold tracking-tight text-foreground">
            Empresas que <span className="text-primary">confiam na TEC.IN</span>.
          </h2>
        </div>
        <div className="grid md:grid-cols-3 gap-5">
          {TESTIMONIALS.map((t, idx) => (
            <div key={idx} className="bg-white rounded-xl border border-border p-7 hover:border-primary/30 hover:shadow-lg transition-all">
              <Quote className="w-8 h-8 text-primary/20 mb-4" />
              <div className="flex gap-1 mb-4">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-4 h-4 fill-primary text-primary" />
                ))}
              </div>
              <p className="text-sm text-foreground/70 leading-relaxed mb-6">"{t.quote}"</p>
              <div className="pt-4 border-t border-border">
                <div className="font-heading font-bold text-foreground">{t.author}</div>
                <div className="text-xs text-foreground/50 mt-0.5">{t.role}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}