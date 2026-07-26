import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { uiTranslations, type UiKey } from "./ui";
import { categoryTranslations } from "./categories";

export type Locale = "ro" | "en";
export const LOCALES: Locale[] = ["ro", "en"];

const STORAGE_KEY = "capital-ipx-locale";

function readStoredLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "ro" || stored === "en") return stored;
  } catch {
    /* private mode — fall through to the default */
  }
  // Romanian is the default language regardless of browser locale.
  return "ro";
}

type LocaleContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: UiKey, vars?: Record<string, string | number>) => string;
  categoryLabel: (category: { name: string; name_key?: string | null }) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => readStoredLocale());

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* private mode — locale still applies for this page load */
    }
  }, []);

  const t = useCallback(
    (key: UiKey, vars?: Record<string, string | number>) => {
      let text: string = uiTranslations[locale][key] ?? uiTranslations.ro[key] ?? key;
      if (vars) {
        for (const [name, value] of Object.entries(vars)) {
          text = text.replaceAll(`{${name}}`, String(value));
        }
      }
      return text;
    },
    [locale],
  );

  const categoryLabel = useCallback(
    (category: { name: string; name_key?: string | null }) => {
      if (category.name_key && categoryTranslations[category.name_key]) {
        return categoryTranslations[category.name_key][locale];
      }
      return category.name;
    },
    [locale],
  );

  const value = useMemo(() => ({ locale, setLocale, t, categoryLabel }), [locale, setLocale, t, categoryLabel]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within a LocaleProvider");
  return ctx;
}
