import { useState, useLayoutEffect } from "react";

const PANEL_THEME_KEY = "sentix-panel-theme";
const LEGACY_THEME_KEY = "sentix-theme";

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem(PANEL_THEME_KEY) || localStorage.getItem(LEGACY_THEME_KEY) || "light";
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem(PANEL_THEME_KEY, theme);

    return () => {
      root.classList.remove("dark");
    };
  }, [theme]);

  const toggleTheme = () => setTheme(prev => prev === "dark" ? "light" : "dark");

  return { theme, toggleTheme };
}
