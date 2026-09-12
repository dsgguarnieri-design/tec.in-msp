import React, { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Calendar, Clock, ArrowLeft, ArrowRight, Shield } from "lucide-react";
import { getArticleBySlug, ARTICLES } from "@/lib/articles";
import Navbar from "@/components/tecin/Navbar";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";

function ArticleContent({ blocks }) {
  return (
    <div className="space-y-5">
      {blocks.map((block, idx) => {
        if (block.type === "heading") {
          return (
            <h2 key={idx} className="text-2xl font-heading font-bold text-foreground mt-8">
              {block.text}
            </h2>
          );
        }
        if (block.type === "paragraph") {
          return (
            <p key={idx} className="text-base text-foreground/70 leading-relaxed">
              {block.text}
            </p>
          );
        }
        if (block.type === "list") {
          return (
            <ul key={idx} className="space-y-2.5 my-4">
              {block.items.map((item, i) => (
                <li key={i} className="flex items-start gap-3 text-base text-foreground/70 leading-relaxed">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary mt-2.5 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          );
        }
        return null;
      })}
    </div>
  );
}

export default function ArtigoDetalhe() {
  const { slug } = useParams();
  const article = getArticleBySlug(slug);

  useEffect(() => {
    if (!article) return;

    document.title = `${article.title} | TEC.IN MSP`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute("content", article.excerpt);

    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: article.title,
      description: article.excerpt,
      datePublished: article.date,
      dateModified: article.date,
      author: {
        "@type": "Organization",
        name: "TEC.IN MSP",
      },
      publisher: {
        "@type": "Organization",
        name: "TEC.IN MSP",
        logo: {
          "@type": "ImageObject",
          url: "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png",
        },
      },
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": `https://tecinmsp.com.br/artigos/${article.slug}`,
      },
    });
    script.id = "article-jsonld";
    document.head.appendChild(script);

    return () => {
      document.title = "TEC.IN MSP | Backup em Nuvem Corporativo, Segurança e Recuperação de Dados";
      const existing = document.getElementById("article-jsonld");
      if (existing) existing.remove();
    };
  }, [article, slug]);

  if (!article) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <div className="pt-40 pb-20 text-center">
          <h1 className="text-3xl font-heading font-bold mb-4">Artigo não encontrado</h1>
          <Link to="/artigos" className="text-primary font-semibold hover:underline">
            Ver todos os artigos
          </Link>
        </div>
        <ComplianceFooter />
      </div>
    );
  }

  const relatedArticles = ARTICLES.filter((a) => a.slug !== slug).slice(0, 2);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-40 pb-12 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-white via-white to-secondary/40" />
        <div className="absolute inset-0 grid-bg-light opacity-50" />

        <div className="relative z-10 max-w-3xl mx-auto px-6">
          <Link
            to="/artigos"
            className="inline-flex items-center gap-2 text-sm font-semibold text-foreground/50 hover:text-primary transition-colors mb-8"
          >
            <ArrowLeft className="w-4 h-4" />
            Todos os artigos
          </Link>

          <div className="flex items-center gap-3 mb-5">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-mono-tech font-semibold tracking-wide">
              {article.category}
            </span>
            <span className="font-mono-tech text-xs text-foreground/40 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {article.readTime}
            </span>
            <span className="font-mono-tech text-xs text-foreground/40 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              {new Date(article.date).toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "long",
                year: "numeric",
              })}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-heading font-extrabold tracking-tight leading-[1.1] text-foreground">
            {article.title}
          </h1>
          <p className="mt-4 text-lg text-foreground/60 leading-relaxed">{article.excerpt}</p>
        </div>
      </section>

      {/* Article body */}
      <section className="relative pb-16 overflow-hidden bg-white">
        <div className="max-w-3xl mx-auto px-6">
          <ArticleContent blocks={article.content} />

          {/* CTA */}
          <div className="mt-12 p-8 rounded-xl bg-secondary/50 border border-border text-center">
            <Shield className="w-10 h-10 text-primary mx-auto mb-4" />
            <h3 className="text-xl font-heading font-bold mb-2 text-foreground">
              Pronto para proteger seus dados?
            </h3>
            <p className="text-sm text-foreground/60 mb-6 max-w-md mx-auto">
              Solicite uma auditoria de conectividade gratuita com a TEC.IN MSP e
              descubra como proteger sua infraestrutura de backup.
            </p>
            <a
              href="https://wa.me/551931991671"
              target="_blank"
              rel="noopener noreferrer"
              className="liquid-fill relative inline-flex items-center gap-2 px-6 py-3 rounded-md bg-primary text-white font-semibold hover:bg-primary/90 transition-colors orange-pulse"
            >
              Solicitar Auditoria Gratuita
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Related articles */}
      <section className="relative py-12 overflow-hidden bg-secondary/30">
        <div className="max-w-5xl mx-auto px-6">
          <h3 className="text-xl font-heading font-bold mb-6 text-foreground">
            Artigos relacionados
          </h3>
          <div className="grid md:grid-cols-2 gap-5">
            {relatedArticles.map((rel) => (
              <Link
                key={rel.slug}
                to={`/artigos/${rel.slug}`}
                className="group bg-white rounded-xl border border-border p-6 hover:border-primary/30 hover:shadow-md transition-all"
              >
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-mono-tech font-semibold tracking-wide mb-3">
                  {rel.category}
                </span>
                <h4 className="text-base font-heading font-bold mb-2 text-foreground group-hover:text-primary transition-colors">
                  {rel.title}
                </h4>
                <p className="text-sm text-foreground/50 line-clamp-2">{rel.excerpt}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <ComplianceFooter />
      <FloatingWhatsApp />
    </div>
  );
}