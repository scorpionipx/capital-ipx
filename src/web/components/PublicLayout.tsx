import { Outlet } from "react-router-dom";
import { useLocale } from "../lib/i18n/context";
import LocaleThemeSwitcher from "./LocaleThemeSwitcher";

export default function PublicLayout() {
  const { t } = useLocale();
  return (
    <div className="flex min-h-dvh flex-col bg-surface-alt text-ink">
      <header className="border-b border-border bg-surface/95">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          <span className="text-lg font-semibold text-brand">{t("nav.appName")}</span>
          <span className="flex-1" />
          <LocaleThemeSwitcher />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <Outlet />
      </main>
    </div>
  );
}
