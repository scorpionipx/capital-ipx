import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { useLocale } from "../lib/i18n/context";
import { formatDate } from "../lib/money";
import type { CategoryRule } from "../lib/types";

export default function AdvancedRules() {
  const { t, locale, categoryLabel } = useLocale();
  const [rules, setRules] = useState<CategoryRule[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function load() {
    void api.get<CategoryRule[]>("/categories/rules").then(setRules);
  }

  useEffect(load, []);

  async function confirmDelete(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await api.delete(`/categories/rules/${id}`);
      setConfirmingId(null);
      load();
    } catch {
      setError(t("common.error"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link to="/advanced" className="flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> {t("common.back")}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">{t("rules.title")}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t("rules.subtitle")}</p>
      </div>

      {error && <p className="text-sm text-expense">{error}</p>}

      {rules === null ? (
        <p className="text-sm text-ink-muted">{t("common.loading")}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-ink-muted">
                <th className="px-3 py-2 font-medium">{t("rules.pattern")}</th>
                <th className="px-3 py-2 font-medium">{t("import.type")}</th>
                <th className="px-3 py-2 font-medium">{t("import.category")}</th>
                <th className="px-3 py-2 font-medium">{t("rules.createdAt")}</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 align-top font-mono text-xs">{rule.pattern}</td>
                  <td
                    className={`whitespace-nowrap px-3 py-2 align-top ${
                      rule.kind === "income" ? "text-income" : "text-expense"
                    }`}
                  >
                    {t(rule.kind === "income" ? "dashboard.income" : "dashboard.expense")}
                  </td>
                  <td className="px-3 py-2 align-top">
                    {categoryLabel({ name: rule.category_name, name_key: rule.category_name_key })}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 align-top text-ink-muted">
                    {formatDate(rule.created_at.slice(0, 10), locale)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 align-top">
                    {confirmingId === rule.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === rule.id}
                          onClick={() => confirmDelete(rule.id)}
                          className="text-xs font-medium text-expense disabled:opacity-50"
                        >
                          {t("common.confirm")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingId(null)}
                          className="text-xs font-medium text-ink-muted"
                        >
                          {t("common.cancel")}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingId(rule.id)}
                        className="text-ink-muted hover:text-expense"
                        title={t("common.delete")}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {rules.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-sm text-ink-muted">
                    {t("rules.empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
