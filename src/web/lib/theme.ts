import { useCallback, useState } from "react";

// Light/dark theme. A per-device display preference: stored in localStorage,
// applied as a `dark` class on <html> that styles.css keys its tokens on.
export type Theme = "light" | "dark";

const KEY = "capital-ipx-theme";

export function getTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* private mode — theme still applies for this page load */
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => getTheme());
  const setTheme = useCallback((next: Theme) => {
    applyTheme(next);
    setThemeState(next);
  }, []);
  return { theme, setTheme };
}
