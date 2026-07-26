import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Search, X } from "lucide-react";
import { api } from "../lib/api";
import { useLocale } from "../lib/i18n/context";
import { formatMoney } from "../lib/money";
import type { Transaction } from "../lib/types";

type SortField = "date" | "amount";

type Props = {
  categoryId: string;
  categoryLabel: string;
  from: string;
  to: string;
  onClose: () => void;
};

export default function CategoryTransactionsModal({ categoryId, categoryLabel, from, to, onClose }: Props) {
  const { t, locale } = useLocale();
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [query, setQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    const params = new URLSearchParams({ category_id: categoryId, type: "expense", from, to, limit: "500" });
    void api.get<{ items: Transaction[] }>(`/transactions?${params}`).then((res) => setRows(res.items));
  }, [categoryId, from, to]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function toggleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  }

  const visibleRows = useMemo(() => {
    if (!rows) return [];
    const needle = query.trim().toLowerCase();
    const filtered = needle ? rows.filter((r) => (r.description ?? "").toLowerCase().includes(needle)) : rows;
    const sorted = [...filtered].sort((a, b) => {
      const cmp = sortField === "date" ? a.occurred_on.localeCompare(b.occurred_on) : a.amount - b.amount;
      return sortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [rows, query, sortField, sortDir]);

  const SortIcon = sortDir === "asc" ? ArrowUp : ArrowDown;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={categoryLabel}
      >
        <div className="flex items-center justify-between border-b border-border p-4">
          <h2 className="text-lg font-semibold">{categoryLabel}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="rounded-lg p-1 text-ink-muted hover:bg-surface-raised hover:text-ink"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="border-b border-border p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("transactions.searchPlaceholder")}
              className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {rows === null ? (
            <p className="p-6 text-center text-sm text-ink-muted">{t("common.loading")}</p>
          ) : visibleRows.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-muted">{t("transactions.empty")}</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr className="border-b border-border text-left text-ink-muted">
                  <th className="px-4 py-2 font-medium">
                    <button type="button" onClick={() => toggleSort("date")} className="flex items-center gap-1">
                      {t("import.date")}
                      {sortField === "date" && <SortIcon className="size-3" />}
                    </button>
                  </th>
                  <th className="px-4 py-2 font-medium">{t("import.description")}</th>
                  <th className="px-4 py-2 text-right font-medium">
                    <button type="button" onClick={() => toggleSort("amount")} className="ml-auto flex items-center gap-1">
                      {t("import.amount")}
                      {sortField === "amount" && <SortIcon className="size-3" />}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.id} className="border-b border-border last:border-0">
                    <td className="whitespace-nowrap px-4 py-2 align-top">{row.occurred_on}</td>
                    <td className="px-4 py-2 align-top">
                      {row.description}
                      <span className="ml-1.5 text-xs text-ink-muted">{row.account_name}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-right align-top font-medium text-expense">
                      −{formatMoney(row.amount, row.currency_code, row.decimal_places, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
