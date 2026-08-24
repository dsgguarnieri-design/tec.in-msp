import { useState, useEffect } from "react";

const PANEL_THEME_KEY = "sentix-panel-theme";
const LEGACY_THEME_KEY = "sentix-theme";

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem(PANEL_THEME_KEY) || localStorage.getItem(LEGACY_THEME_KEY) || "light";
  });

  useEffect(() => {
    localStorage.setItem(PANEL_THEME_KEY, theme);
    const root = document.documentElement;
    root.classList.toggle("sentix-panel-dark", theme === "dark");
    return () => root.classList.remove("sentix-panel-dark");
  }, [theme]);

  const toggleTheme = () => setTheme(prev => prev === "dark" ? "light" : "dark");

  return { theme, toggleTheme };
}
