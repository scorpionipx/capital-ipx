import { Moon, Sun } from "lucide-react";
import { useLocale, LOCALES, type Locale } from "../lib/i18n/context";
import { useTheme } from "../lib/theme";

const LOCALE_LABEL: Record<Locale, string> = { ro: "RO", en: "EN" };

// Language + theme controls usable before login (public pages) and in
// Settings. Pre-auth changes are device-only (localStorage); once signed in,
// Settings additionally persists the language choice to the account.
export default function LocaleThemeSwitcher({ className = "" }: { className?: string }) {
  const { locale, setLocale } = useLocale();
  const { theme, setTheme } = useTheme();

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="flex overflow-hidden rounded-lg border border-border text-xs font-medium">
        {LOCALES.map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLocale(l)}
            className={`px-2 py-1.5 ${locale === l ? "bg-brand text-brand-ink" : "text-ink-muted hover:bg-surface-raised"}`}
            aria-pressed={locale === l}
          >
            {LOCALE_LABEL[l]}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        className="rounded-lg border border-border p-1.5 text-ink-muted hover:bg-surface-raised"
        aria-label="Toggle theme"
      >
        {theme === "dark" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
      </button>
    </div>
  );
}
