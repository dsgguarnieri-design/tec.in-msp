import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";

const STORAGE_KEY = "sentix_accessibility_preferences";
const DEFAULT_PREFERENCES = Object.freeze({
  highContrast: false,
  reduceMotion: false,
  fontScale: 100,
});

const AccessibilityContext = createContext(null);

function normalizePreferences(value = {}) {
  const requestedScale = Number(value.fontScale);
  const fontScale = Number.isFinite(requestedScale)
    ? Math.min(200, Math.max(100, Math.round(requestedScale / 10) * 10))
    : DEFAULT_PREFERENCES.fontScale;

  return {
    highContrast: value.highContrast === true,
    reduceMotion: value.reduceMotion === true,
    fontScale,
  };
}

function readPreferences() {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;

  try {
    return normalizePreferences(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}"));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function AccessibilityProvider({ children }) {
  const [preferences, setPreferences] = useState(readPreferences);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("a11y-high-contrast", preferences.highContrast);
    root.classList.toggle("a11y-reduce-motion", preferences.reduceMotion);
    root.dataset.a11yContrast = preferences.highContrast ? "high" : "default";
    root.dataset.a11yMotion = preferences.reduceMotion ? "reduced" : "default";
    root.dataset.a11yFontScale = String(preferences.fontScale);
    root.style.setProperty("--a11y-font-scale", String(preferences.fontScale / 100));

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // The controls still work during the session when storage is unavailable.
    }
  }, [preferences]);

  useEffect(() => {
    const syncPreferences = (event) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;

      try {
        setPreferences(normalizePreferences(JSON.parse(event.newValue)));
      } catch {
        // Ignore malformed values written by another tab.
      }
    };

    window.addEventListener("storage", syncPreferences);
    return () => window.removeEventListener("storage", syncPreferences);
  }, []);

  const value = useMemo(() => ({
    preferences,
    updatePreferences(values) {
      setPreferences((current) => normalizePreferences({ ...current, ...values }));
    },
    resetPreferences() {
      setPreferences(DEFAULT_PREFERENCES);
    },
  }), [preferences]);

  return (
    <AccessibilityContext.Provider value={value}>
      <MotionConfig reducedMotion={preferences.reduceMotion ? "always" : "user"}>
        {children}
      </MotionConfig>
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) throw new Error("useAccessibility must be used inside AccessibilityProvider");
  return context;
}

