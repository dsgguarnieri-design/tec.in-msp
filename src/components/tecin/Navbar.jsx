import React, { useState, useEffect } from "react";
import { Menu, X, Lock, ChevronDown, Sparkles, Moon, Sun, Cloud } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useSiteTheme } from "@/hooks/useSiteTheme";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/40d7a096c_logo2.png";

const SOLUTION_LINKS = [
  { label: "Plataforma", href: "/backup#plataforma" },
  { label: "Segurança", href: "/backup#seguranca" },
  { label: "Recuperação", href: "/backup#recuperacao" },
  { label: "Conformidade", href: "/backup#conformidade" },
];

const HERO_SECTION_ID = "hero-backup";
const HERO_HREF = "/backup";

const SENTIX_LINK = { label: "Sentix AI", to: "/sentix-ia" };
const CLOUD_LINK = { label: "Cloud Computing", to: "/cloud" };

const PAGE_LINKS = [
  { label: "TI Verde", to: "/ti-verde" },
  { label: "Artigos", to: "/artigos" },
  { label: "Sobre", to: "/sobre" },
  { label: "Contato", to: "/contato" },
];

export default function Navbar({ overlay = true }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const location = useLocation();
  const { theme, toggleTheme } = useSiteTheme();

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 20);

      const triggerLine = window.innerHeight * 0.4;
      let current = "";
      const trackedIds = [HERO_SECTION_ID, ...SOLUTION_LINKS.map((l) => l.href.split("#")[1])];
      for (const id of trackedIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= triggerLine) {
          current = id;
        }
      }
      setActiveSection(current);
    };
    window.addEventListener("scroll", onScroll);
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`${overlay ? "fixed top-0 left-0 right-0" : "relative"} z-50 transition-all duration-300 ${
        scrolled ? "bg-background/95 backdrop-blur-md shadow-sm py-2" : "py-3 bg-background/80 backdrop-blur-sm"
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 flex items-center justify-center">
        <Link to="/" className="flex items-center gap-3">
          <img
            src={LOGO_URL}
            alt="TEC.IN MSP"
            className={`h-32 sm:h-36 lg:h-44 w-auto transition-all duration-300 ${theme === "dark" ? "brightness-0 invert opacity-95" : ""}`}
          />
        </Link>

        <nav className="hidden lg:flex items-center gap-8 mx-auto">
          {/* Sentix AI - primeiro */}
          <Link
            to={SENTIX_LINK.to}
            className={`relative inline-flex items-center gap-1.5 px-1 py-2 text-sm font-medium tracking-wide transition-colors ${
              location.pathname === SENTIX_LINK.to
                ? "text-primary"
                : "text-foreground/70 hover:text-primary"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            {SENTIX_LINK.label}
            <span className={`absolute -bottom-1.5 left-0 h-0.5 bg-primary transition-all duration-300 ${
              location.pathname === SENTIX_LINK.to ? "w-full opacity-100" : "w-0 opacity-0"
            }`} />
          </Link>
          {/* Cloud Computing */}
          <Link
            to={CLOUD_LINK.to}
            className={`relative inline-flex items-center gap-1.5 px-1 py-2 text-sm font-medium tracking-wide transition-colors ${
              location.pathname === "/servicos" ? "text-primary" : "text-foreground/70 hover:text-primary"
            }`}
          >
            <Cloud className="w-3.5 h-3.5 text-primary" />
            {CLOUD_LINK.label}
            <span className={`absolute -bottom-1.5 left-0 h-0.5 bg-primary transition-all duration-300 ${
              location.pathname === "/servicos" ? "w-full opacity-100" : "w-0 opacity-0"
            }`} />
          </Link>
          {/* Backup Gerenciado Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setSolutionsOpen(true)}
            onMouseLeave={() => setSolutionsOpen(false)}
            onFocus={() => setSolutionsOpen(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setSolutionsOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSolutionsOpen(false);
            }}
          >
            <Link
              to={HERO_HREF}
              className={`flex items-center gap-1 text-sm transition-colors font-medium tracking-wide relative ${
                activeSection ? "text-primary" : "text-foreground/70 hover:text-primary"
              }`}
              aria-haspopup="menu"
              aria-expanded={solutionsOpen}
            >
              Backup Gerenciado
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${solutionsOpen ? "rotate-180" : ""}`} />
              <span
                className={`absolute -bottom-1.5 left-0 h-0.5 bg-primary transition-all duration-300 ${
                  activeSection ? "w-full opacity-100" : "w-0 opacity-0"
                }`}
              />
            </Link>
            {solutionsOpen && (
              <div className="absolute top-full left-1/2 -translate-x-1/2 pt-2 w-56">
                <div className="bg-popover rounded-lg shadow-lg border border-border py-2">
                  {SOLUTION_LINKS.map((link) => {
                    const id = link.href.split("#")[1] || link.href;
                    const isActive = activeSection === id;
                    return (
                      <Link
                        key={link.href}
                        to={link.href}
                        className={`flex items-center px-4 py-2 text-sm transition-colors ${
                          isActive
                            ? "text-primary font-semibold bg-primary/5"
                            : "text-foreground/70 hover:text-primary hover:bg-secondary/50"
                        }`}
                      >
                        {link.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          {PAGE_LINKS.map((link) => {
            const isActive = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`text-sm transition-colors font-medium tracking-wide relative ${
                  isActive
                    ? "text-primary"
                    : "text-foreground/70 hover:text-primary"
                }`}
              >
                {link.label}
                <span
                  className={`absolute -bottom-1.5 left-0 h-0.5 bg-primary transition-all duration-300 ${
                    isActive ? "w-full opacity-100" : "w-0 opacity-0"
                  }`}
                />
              </Link>
            );
          })}
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-8 w-8 -mx-3 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-secondary"
            aria-label={theme === "dark" ? "Ativar modo claro no site" : "Ativar modo escuro no site"}
            title={theme === "dark" ? "Modo claro" : "Modo escuro"}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Link
            to="/intranet"
            className="liquid-fill relative inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            Login Sentix AI
          </Link>
        </nav>

        <button
          className="lg:hidden text-foreground"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Menu"
          aria-expanded={mobileOpen}
          aria-controls="menu-principal-mobile"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div id="menu-principal-mobile" className="lg:hidden bg-popover/95 backdrop-blur-md mt-3 mx-4 rounded-lg p-6 flex flex-col gap-4 shadow-lg border border-border">
          {/* Sentix AI - primeiro */}
          <Link
            to={SENTIX_LINK.to}
            onClick={() => setMobileOpen(false)}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md text-sm font-semibold transition-colors ${
              location.pathname === SENTIX_LINK.to
                ? "border border-border bg-secondary text-foreground"
                : "bg-foreground/5 text-foreground hover:bg-foreground/10"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            {SENTIX_LINK.label}
          </Link>
          <Link
            to={CLOUD_LINK.to}
            onClick={() => setMobileOpen(false)}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md text-sm font-semibold transition-colors ${
              location.pathname === "/servicos"
                ? "border border-border bg-secondary text-foreground"
                : "bg-foreground/5 text-foreground hover:bg-foreground/10"
            }`}
          >
            <Cloud className="w-3.5 h-3.5 text-primary" />
            {CLOUD_LINK.label}
          </Link>
          {/* Backup Gerenciado - expansível no mobile */}
          <div>
            <div className="flex items-center justify-between w-full">
              <Link
                to={HERO_HREF}
                onClick={() => setMobileOpen(false)}
                className={`text-sm transition-colors ${
                  activeSection === HERO_SECTION_ID
                    ? "text-primary font-semibold"
                    : "text-foreground/70 hover:text-primary"
                }`}
              >
                Backup Gerenciado
              </Link>
              <button
                onClick={() => setSolutionsOpen(!solutionsOpen)}
                className="text-foreground/70 hover:text-primary transition-colors"
                aria-label="Exibir opções de Backup Gerenciado"
                aria-expanded={solutionsOpen}
              >
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${solutionsOpen ? "rotate-180" : ""}`} />
              </button>
            </div>
            {solutionsOpen && (
              <div className="mt-2 ml-3 flex flex-col gap-2 border-l border-border pl-3">
                {SOLUTION_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    to={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="text-sm text-foreground/60 hover:text-primary transition-colors"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
          {PAGE_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className={`text-sm transition-colors ${
                location.pathname === link.to
                  ? "text-primary font-semibold"
                  : "text-foreground/70 hover:text-primary"
              }`}
            >
              {link.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === "dark" ? "Modo claro" : "Modo escuro"}
          </button>
          <Link
            to="/intranet"
            onClick={() => setMobileOpen(false)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            Login Sentix AI
          </Link>
        </div>
      )}
    </header>
  );
}