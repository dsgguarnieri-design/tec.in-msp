import React, { useState, useEffect } from "react";
import { Cookie, X, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

const STORAGE_KEY = "tecin_cookie_consent_v1";

export default function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [prefs, setPrefs] = useState({
    essential: true,
    analytics: false,
    marketing: false,
  });

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      const t = setTimeout(() => setVisible(true), 1200);
      return () => clearTimeout(t);
    }
    try {
      const saved = JSON.parse(stored);
      setPrefs({ essential: true, analytics: Boolean(saved.analytics), marketing: Boolean(saved.marketing) });
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      setVisible(true);
    }
  }, []);

  const save = (consent) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...consent, timestamp: Date.now() }));
    window.dispatchEvent(new Event("tecin:consent-changed"));
    setVisible(false);
  };

  const handleAcceptAll = () =>
    save({ essential: true, analytics: true, marketing: true });

  const handleRejectAll = () =>
    save({ essential: true, analytics: false, marketing: false });

  const handleSavePrefs = () => save(prefs);

  if (!visible) {
    return (
      <button
        type="button"
        onClick={() => { setShowDetails(true); setVisible(true); }}
        className="fixed bottom-3 left-3 z-[59] inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 py-2 text-[11px] font-semibold text-foreground/70 shadow-md backdrop-blur hover:border-primary/40 hover:text-primary"
        aria-label="Reabrir preferências de cookies"
      >
        <Cookie className="h-3.5 w-3.5" /> Preferências
      </button>
    );
  }

  return (
    <div className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-4 sm:max-w-sm z-[60] animate-in slide-in-from-bottom duration-300">
      <div className="bg-card rounded-xl border border-border shadow-xl overflow-hidden">
        <div className="p-4">
          <div className="flex items-start gap-3 mb-2">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Cookie className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-heading font-bold text-foreground">
                Cookies & Privacidade
              </h3>
              <p className="text-xs text-foreground/55 leading-relaxed mt-1">
                Usamos recursos essenciais e, somente com sua autorização de marketing, o Google Ads. Preferências analíticas não ativam rastreamento nesta versão.
               {" "}
                <Link to="/sobre" className="text-primary underline-offset-2 hover:underline">
                  Saiba mais
                </Link>
              </p>
            </div>
            <button
              onClick={handleRejectAll}
              className="text-foreground/40 hover:text-foreground transition-colors shrink-0"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {showDetails && (
            <div className="mb-3 space-y-2">
              <CookieCategory label="Essenciais" checked disabled />
              <CookieCategory
                label="Analíticos"
                checked={prefs.analytics}
                onChange={(v) => setPrefs({ ...prefs, analytics: v })}
              />
              <CookieCategory
                label="Marketing"
                checked={prefs.marketing}
                onChange={(v) => setPrefs({ ...prefs, marketing: v })}
              />
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={handleAcceptAll}
              className="flex-1 inline-flex items-center justify-center px-3 py-2 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors"
            >
              Aceitar todos
            </button>
            <button
              onClick={handleRejectAll}
              className="inline-flex items-center justify-center px-3 py-2 rounded-md border border-border text-foreground text-xs font-semibold hover:border-primary hover:text-primary transition-colors"
            >
              Recusar
            </button>
            <button
              onClick={() => (showDetails ? handleSavePrefs() : setShowDetails(true))}
              className="inline-flex items-center justify-center px-3 py-2 rounded-md text-foreground/60 text-xs font-medium hover:text-primary transition-colors"
            >
              {showDetails ? "Salvar" : "Personalizar"}
            </button>
          </div>

          <div className="flex items-center gap-1 mt-2.5 text-[10px] text-foreground/40">
            <ShieldCheck className="w-3 h-3" />
            <span className="font-mono-tech">LGPD · Lei nº 13.709/2018</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function CookieCategory({ label, checked, disabled, onChange }) {
  return (
    <label className={`flex items-center gap-2 rounded-md border border-border bg-secondary/30 px-3 py-2 ${disabled ? "opacity-60" : "cursor-pointer hover:border-primary/30 transition-colors"}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
        className="w-3.5 h-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer"
      />
      <span className="text-xs font-medium text-foreground">{label}</span>
    </label>
  );
}