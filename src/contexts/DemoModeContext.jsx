import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";

const DemoModeContext = createContext(null);
const STORAGE_KEY = "sentix_demo_mode";

export function DemoModeProvider({ children }) {
  const [demoMode, setDemoMode] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) === "true"; } catch { return false; }
  });
  const [demoPanelOpen, setDemoPanelOpen] = useState(false);

  const toggle = useCallback(() => {
    setDemoMode((prev) => {
      const next = !prev;
      try { localStorage.setItem(STORAGE_KEY, String(next)); } catch {}
      return next;
    });
  }, []);

  const enable = useCallback(() => {
    setDemoMode(true);
    try { localStorage.setItem(STORAGE_KEY, "true"); } catch {}
  }, []);

  const disable = useCallback(() => {
    setDemoMode(false);
    try { localStorage.setItem(STORAGE_KEY, "false"); } catch {}
  }, []);

  return (
    <DemoModeContext.Provider value={{ demoMode, toggle, enable, disable, demoPanelOpen, setDemoPanelOpen }}>
      {children}
    </DemoModeContext.Provider>
  );
}

export function useDemoMode() {
  const ctx = useContext(DemoModeContext);
  if (!ctx) return { demoMode: false, toggle: () => {}, enable: () => {}, disable: () => {}, demoPanelOpen: false, setDemoPanelOpen: () => {} };
  return ctx;
}

/**
 * Retorna o filtro de query para isolar dados demo de produção.
 * - Demo mode ON: mostra apenas is_demo: true
 * - Demo mode OFF: mostra apenas is_demo != true (inclui registros sem o campo)
 */
export function useDemoFilter() {
  const { demoMode } = useDemoMode();
  return useMemo(() => demoMode ? { is_demo: true } : { is_demo: { $ne: true } }, [demoMode]);
}

export function useIsDemoMode() {
  const { demoMode } = useDemoMode();
  return demoMode;
}