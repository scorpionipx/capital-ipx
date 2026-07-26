import { useEffect } from "react";
import { Navigate, NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, List, LogOut, SlidersHorizontal, Tags, Upload, Settings as SettingsIcon } from "lucide-react";
import { authClient, useSession } from "../lib/auth-client";
import { useLocale, type Locale } from "../lib/i18n/context";

const NAV_ITEMS = [
  { to: "/dashboard", key: "nav.dashboard", Icon: LayoutDashboard },
  { to: "/transactions", key: "nav.transactions", Icon: List },
  { to: "/import", key: "nav.import", Icon: Upload },
  { to: "/categories", key: "nav.categories", Icon: Tags },
  { to: "/advanced", key: "nav.advanced", Icon: SlidersHorizontal },
  { to: "/settings", key: "nav.settings", Icon: SettingsIcon },
] as const;

export default function AuthedLayout() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const { t, setLocale } = useLocale();

  useEffect(() => {
    const userLocale = (session?.user as { locale?: string } | undefined)?.locale;
    if (userLocale === "ro" || userLocale === "en") setLocale(userLocale as Locale);
  }, [session, setLocale]);

  if (isPending) return <p className="py-20 text-center text-sm text-ink-muted">{t("common.loading")}</p>;
  if (!session) return <Navigate to="/login" replace />;

  async function handleSignOut() {
    await authClient.signOut();
    navigate("/login");
  }

  return (
    <div className="min-h-dvh bg-surface-alt text-ink">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-4 px-4 sm:px-6">
          <span className="text-lg font-semibold text-brand">{t("nav.appName")}</span>
          <nav className="ml-3 hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {NAV_ITEMS.map(({ to, key }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium ${
                    isActive ? "bg-brand text-brand-ink" : "text-ink-muted hover:bg-surface-raised"
                  }`
                }
              >
                {t(key)}
              </NavLink>
            ))}
          </nav>
          <span className="flex-1" />
          <button
            onClick={handleSignOut}
            className="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-raised md:flex"
            title={session.user.email}
          >
            <LogOut className="size-4" aria-hidden /> {t("nav.logout")}
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-6 pb-28 sm:px-6 sm:py-8 md:pb-10">
        <Outlet />
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-border bg-surface px-1 pb-[max(.4rem,env(safe-area-inset-bottom))] pt-1 md:hidden"
        aria-label="Main navigation"
      >
        {NAV_ITEMS.map(({ to, key, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium ${
                isActive ? "text-brand" : "text-ink-muted"
              }`
            }
          >
            <Icon className="size-5" aria-hidden />
            {t(key)}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
