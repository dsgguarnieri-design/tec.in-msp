import React from "react";
import usePageMeta from "@/hooks/usePageMeta";
import { Link } from "react-router-dom";
import { Calendar, ArrowRight, ArrowLeft } from "lucide-react";
import { ARTICLES } from "@/lib/articles";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

export default function Artigos() {
  usePageMeta({
    title: "Artigos e Guias de TI para Empresas | TEC.IN MSP",
    description: "Guias práticos sobre backup em nuvem, proteção contra ransomware, Microsoft 365 e recuperação de desastre para empresas.",
  });
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-56 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-white via-white to-secondary/40" />
        <div className="absolute inset-0 grid-bg-light opacity-50" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-secondary border border-border mb-6">
            <span className="font-mono-tech text-xs text-foreground/70 tracking-widest">
              // KNOWLEDGE BASE
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-heading font-extrabold tracking-tight leading-[1.05] text-foreground">
            Artigos e
            <br />
            <span className="text-primary text-glow-orange">INSIGHTS TÉCNICOS</span>
          </h1>
          <p className="mt-5 text-base sm:text-lg text-foreground/60 max-w-2xl mx-auto leading-relaxed">
            Guias práticos sobre backup em nuvem, segurança de dados, recuperação de
            desastre e boas práticas de TI corporativa.
          </p>
        </div>
      </section>

      {/* Articles list */}
      <section className="relative py-16 overflow-hidden bg-secondary/30">
        <div className="absolute inset-0 grid-bg-light opacity-40" />

        <div className="relative z-10 max-w-7xl mx-auto px-6">
          <div className="grid md:grid-cols-2 gap-6">
            {ARTICLES.map((article) => (
              <Link
                key={article.slug}
                to={`/artigos/${article.slug}`}
                className="group bg-white rounded-xl border border-border p-7 hover:border-primary/30 hover:shadow-lg transition-all duration-300 flex flex-col"
              >
                <div className="flex items-center gap-3 mb-4">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-mono-tech font-semibold tracking-wide">
                    {article.category}
                  </span>
                  <span className="font-mono-tech text-xs text-foreground/40">{article.readTime}</span>
                </div>

                <h2 className="text-xl font-heading font-bold mb-3 text-foreground group-hover:text-primary transition-colors">
                  {article.title}
                </h2>
                <p className="text-sm text-foreground/60 leading-relaxed mb-5 flex-1">
                  {article.excerpt}
                </p>

                <div className="flex items-center justify-between pt-4 border-t border-border">
                  <div className="flex items-center gap-2 text-xs text-foreground/40">
                    <Calendar className="w-3.5 h-3.5" />
                    <span className="font-mono-tech">
                      {new Date(article.date).toLocaleDateString("pt-BR", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary group-hover:gap-2 transition-all">
                    Ler artigo
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Back to home */}
          <div className="mt-12 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-semibold text-foreground/60 hover:text-primary transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar para o início
            </Link>
          </div>
        </div>
      </section>

      <FloatingWhatsApp />
      <ComplianceFooter />
    </div>
  );
}