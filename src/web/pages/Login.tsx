import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authClient } from "../lib/auth-client";
import { useAppConfig } from "../lib/config";
import { useLocale } from "../lib/i18n/context";

export default function Login() {
  const navigate = useNavigate();
  const config = useAppConfig();
  const { t } = useLocale();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const { error: err } = await authClient.signIn.email({ email, password });
    setBusy(false);
    if (err) {
      setError(err.message ?? t("auth.invalidCredentials"));
      return;
    }
    navigate("/dashboard");
  }

  async function signInWithGoogle() {
    setError(null);
    const { error: err } = await authClient.signIn.social({ provider: "google", callbackURL: "/dashboard" });
    if (err) setError(err.message ?? t("common.error"));
  }

  return (
    <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-sm">
      <h1 className="text-2xl font-semibold">{t("auth.login")}</h1>
      <p className="mb-5 mt-1 text-sm text-ink-muted">{t("auth.tagline")}</p>
      <form onSubmit={onSubmit} className="space-y-4">
        <label className="block">
          <span className="text-sm text-ink-muted">{t("auth.email")}</span>
          <input
            type="email"
            className="mt-1 w-full rounded-lg border border-border px-3 py-2"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        <label className="block">
          <span className="text-sm text-ink-muted">{t("auth.password")}</span>
          <input
            type="password"
            className="mt-1 w-full rounded-lg border border-border px-3 py-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-expense">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-brand py-2 font-medium text-brand-ink disabled:opacity-50"
        >
          {busy ? "…" : t("auth.signIn")}
        </button>
      </form>

      {config?.googleAuth && (
        <button
          type="button"
          onClick={signInWithGoogle}
          className="mt-3 w-full rounded-lg border border-border py-2 font-medium hover:bg-surface-raised"
        >
          {t("auth.continueWithGoogle")}
        </button>
      )}

      <p className="mt-4 text-sm text-ink-muted">
        {t("auth.noAccount")}{" "}
        <Link to="/register" className="text-brand underline">
          {t("auth.createAccount")}
        </Link>
      </p>
    </div>
  );
}
