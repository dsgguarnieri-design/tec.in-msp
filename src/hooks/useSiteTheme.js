import { useEffect, useState } from "react";

const SITE_THEME_KEY = "tecin-site-theme";

export function useSiteTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem(SITE_THEME_KEY) || "light");

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("site-dark", theme === "dark");
    localStorage.setItem(SITE_THEME_KEY, theme);

    return () => root.classList.remove("site-dark");
  }, [theme]);

  const toggleTheme = () => setTheme((current) => current === "dark" ? "light" : "dark");

  return { theme, toggleTheme };
}
