import React, { useState, useEffect } from "react";
import { Cookie, X, Check, ShieldCheck } from "lucide-react";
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
  }, []);

  const save = (consent) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...consent, timestamp: Date.now() }));
    setVisible(false);
  };

  const handleAcceptAll = () =>
    save({ essential: true, analytics: true, marketing: true });

  const handleRejectAll = () =>
    save({ essential: true, analytics: false, marketing: false });

  const handleSavePrefs = () => save(prefs);

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-[60] p-4 sm:p-6 animate-in slide-in-from-bottom duration-400">
      <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-border shadow-2xl overflow-hidden">
        <div className="flex flex-col sm:flex-row">
          {/* Icon strip */}
          <div className="sm:w-auto bg-secondary/50 flex items-center justify-center p-6 sm:p-8">
            <div className="w-14 h-14 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
              <Cookie className="w-7 h-7 text-primary" />
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 p-6 sm:p-7">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <div className="font-mono-tech text-xs text-primary tracking-widest mb-1">
                  // LGPD · LEI Nº 13.709/2018
                </div>
                <h3 className="text-lg font-heading font-bold text-foreground">
                  Sua privacidade é prioridade.
                </h3>
              </div>
              <button
                onClick={handleRejectAll}
                className="text-foreground/40 hover:text-foreground transition-colors"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-foreground/60 leading-relaxed mb-5">
              Utilizamos cookies para garantir o funcionamento essencial do site e,
              com seu consentimento, para analisar tráfego e melhorar sua experiência.
              Você pode aceitar todos, recusar os opcionais ou personalizar suas preferências.
              Saiba mais em nossa{" "}
              <Link to="/sobre" className="text-primary font-medium underline-offset-2 hover:underline">
                política de privacidade
              </Link>.
            </p>

            {showDetails && (
              <div className="mb-5 space-y-3">
                <CookieCategory
                  label="Essenciais"
                  desc="Necessários para o funcionamento básico do site. Não podem ser desativados."
                  checked
                  disabled
                />
                <CookieCategory
                  label="Analíticos"
                  desc="Coleta dados anônimos de uso para melhoria contínua do site."
                  checked={prefs.analytics}
                  onChange={(v) => setPrefs({ ...prefs, analytics: v })}
                />
                <CookieCategory
                  label="Marketing"
                  desc="Permite personalizar conteúdo e medir a eficácia de campanhas."
                  checked={prefs.marketing}
                  onChange={(v) => setPrefs({ ...prefs, marketing: v })}
                />
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={handleAcceptAll}
                className="liquid-fill relative inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors"
              >
                <Check className="w-4 h-4" />
                Aceitar todos
              </button>
              <button
                onClick={handleRejectAll}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md border border-border text-foreground text-sm font-semibold hover:border-primary hover:text-primary transition-colors"
              >
                Recusar opcionais
              </button>
              <button
                onClick={() => (showDetails ? handleSavePrefs() : setShowDetails(true))}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md text-foreground/70 text-sm font-medium hover:text-primary transition-colors"
              >
                {showDetails ? "Salvar preferências" : "Personalizar"}
              </button>
            </div>

            <div className="flex items-center gap-1.5 mt-4 text-xs text-foreground/40">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="font-mono-tech">TEC.IN MSP · Em conformidade com a LGPD</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CookieCategory({ label, desc, checked, disabled, onChange }) {
  return (
    <label className={`flex items-start gap-3 rounded-lg border border-border bg-secondary/30 p-4 ${disabled ? "opacity-60" : "cursor-pointer hover:border-primary/30 transition-colors"}`}>
      <div className="flex items-center h-5 mt-0.5">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.checked)}
          className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
        />
      </div>
      <div>
        <div className="text-sm font-semibold text-foreground">{label}</div>
        <div className="text-xs text-foreground/50 leading-relaxed mt-0.5">{desc}</div>
      </div>
    </label>
  );
}