import React, { useState, useEffect } from "react";
import { Menu, X, Shield, Instagram } from "lucide-react";
import { Link } from "react-router-dom";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

const NAV_LINKS = [
  { label: "Plataforma", href: "/#plataforma" },
  { label: "Recuperação", href: "/#recuperacao" },
  { label: "Segurança", href: "/#seguranca" },
  { label: "Conformidade", href: "/#conformidade" },
];

const PAGE_LINKS = [
  { label: "Soluções de TI", to: "/servicos" },
  { label: "Artigos", to: "/artigos" },
  { label: "Sobre", to: "/sobre" },
  { label: "Contato", to: "/contato" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled ? "bg-white/90 backdrop-blur-md shadow-sm py-2" : "py-3 bg-transparent"
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
        <a href="#" className="flex items-center gap-3">
          <img
            src={LOGO_URL}
            alt="TEC.IN MSP"
            className="h-32 sm:h-36 lg:h-44 w-auto transition-all duration-300"
          />
        </a>

        <nav className="hidden lg:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              to={link.href}
              className="text-sm text-foreground/70 hover:text-primary transition-colors font-medium tracking-wide"
            >
              {link.label}
            </Link>
          ))}
          {PAGE_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="text-sm text-foreground/70 hover:text-primary transition-colors font-medium tracking-wide"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-4">
          <div className="flex items-center gap-3">
            <a
              href="https://instagram.com/tecinmsp"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="text-foreground/70 hover:text-primary transition-colors"
            >
              <Instagram className="w-5 h-5" />
            </a>
            <a
              href="#contato"
              className="liquid-fill relative inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors orange-pulse"
            >
              <Shield className="w-4 h-4" />
              Auditar Conectividade
            </a>
          </div>
        </div>

        <button
          className="lg:hidden text-foreground"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Menu"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-white/95 backdrop-blur-md mt-3 mx-4 rounded-lg p-6 flex flex-col gap-4 shadow-lg border border-border">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              to={link.href}
              onClick={() => setMobileOpen(false)}
              className="text-sm text-foreground/70 hover:text-primary transition-colors"
            >
              {link.label}
            </Link>
          ))}
          {PAGE_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className="text-sm text-foreground/70 hover:text-primary transition-colors"
            >
              {link.label}
            </Link>
          ))}
          <a
            href="https://instagram.com/tecinmsp"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMobileOpen(false)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-foreground/70 hover:text-primary transition-colors justify-center"
          >
            <Instagram className="w-5 h-5" />
            @tecinmsp
          </a>
          <a
            href="#contato"
            onClick={() => setMobileOpen(false)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white text-sm font-semibold justify-center"
          >
            <Shield className="w-4 h-4" />
            Auditar Conectividade
          </a>
        </div>
      )}
    </header>
  );
}