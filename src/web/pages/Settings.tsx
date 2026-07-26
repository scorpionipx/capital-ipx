import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { authClient, useSession } from "../lib/auth-client";
import { useLocale, LOCALES, type Locale } from "../lib/i18n/context";
import { useTheme } from "../lib/theme";
import { COMMON_TIMEZONES } from "../lib/timezones";
import { APP_VERSION } from "../lib/version";

const LOCALE_LABEL: Record<Locale, string> = { ro: "Română", en: "English" };

export default function Settings() {
  const { data: session } = useSession();
  const { t, locale, setLocale } = useLocale();
  const { theme, setTheme } = useTheme();
  const [copied, setCopied] = useState(false);
  const [savedField, setSavedField] = useState<"locale" | "timezone" | null>(null);

  const user = session?.user as { uuid?: string; timezone?: string } | undefined;
  const timezone = user?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  async function onLocaleChange(next: Locale) {
    setLocale(next);
    await authClient.updateUser({ locale: next });
    setSavedField("locale");
    setTimeout(() => setSavedField(null), 1500);
  }

  async function onTimezoneChange(next: string) {
    await authClient.updateUser({ timezone: next });
    setSavedField("timezone");
    setTimeout(() => setSavedField(null), 1500);
  }

  async function copyUuid() {
    if (!user?.uuid) return;
    await navigator.clipboard.writeText(user.uuid);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink-muted">{t("settings.language")}</h2>
        <div className="mt-2 flex gap-2">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => onLocaleChange(l)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                locale === l ? "border-brand bg-brand text-brand-ink" : "border-border hover:bg-surface-raised"
              }`}
              aria-pressed={locale === l}
            >
              {LOCALE_LABEL[l]}
            </button>
          ))}
          {savedField === "locale" && <span className="self-center text-xs text-income">{t("common.saved")}</span>}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink-muted">{t("settings.timezone")}</h2>
        <div className="mt-2 flex items-center gap-2">
          <select
            className="w-full rounded-lg border border-border px-3 py-2"
            value={timezone}
            onChange={(e) => onTimezoneChange(e.target.value)}
          >
            {!COMMON_TIMEZONES.includes(timezone) && <option value={timezone}>{timezone}</option>}
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
          {savedField === "timezone" && <span className="text-xs text-income">{t("common.saved")}</span>}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink-muted">{t("settings.theme")}</h2>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`rounded-lg border px-3 py-2 text-sm font-medium ${
              theme === "light" ? "border-brand bg-brand text-brand-ink" : "border-border hover:bg-surface-raised"
            }`}
            aria-pressed={theme === "light"}
          >
            {t("settings.themeLight")}
          </button>
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`rounded-lg border px-3 py-2 text-sm font-medium ${
              theme === "dark" ? "border-brand bg-brand text-brand-ink" : "border-border hover:bg-surface-raised"
            }`}
            aria-pressed={theme === "dark"}
          >
            {t("settings.themeDark")}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink-muted">{t("settings.userId")}</h2>
        <p className="mt-1 text-xs text-ink-muted">{t("settings.userIdHint")}</p>
        <div className="mt-2 flex items-center gap-2">
          <code className="flex-1 truncate rounded-lg border border-border bg-surface-alt px-3 py-2 text-sm">
            {user?.uuid ?? "…"}
          </code>
          <button
            type="button"
            onClick={copyUuid}
            className="flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-surface-raised"
          >
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? t("settings.copied") : t("settings.copy")}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink-muted">{t("settings.version")}</h2>
        <p className="mt-2 text-sm">{APP_VERSION}</p>
      </section>
    </div>
  );
}
