import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { AlertTriangle, Upload } from "lucide-react";
import { api } from "../lib/api";
import { useLocale } from "../lib/i18n/context";
import { formatDate, parseToMinor } from "../lib/money";
import { detectImporter } from "../lib/importers";
import { extractPdfPages } from "../lib/importers/pdf-text";
import { guessCategory, merchantKey, normalizeText } from "../lib/importers/categorize";
import type { ImporterFile, ParsedTransaction, StatementAccountHint } from "../lib/importers/types";
import type { Account, Category, CategoryRule, Transaction } from "../lib/types";

type DuplicateMatch = { occurred_on: string; description: string | null };

type ReviewRow = ParsedTransaction & {
  categoryId: string | null;
  userEdited: boolean;
  checked: boolean;
  needsReview: boolean;
  duplicateOf: DuplicateMatch | null;
};

type Step = "upload" | "review" | "done";

async function readImporterFile(file: File): Promise<ImporterFile> {
  if (file.name.toLowerCase().endsWith(".csv")) {
    return { kind: "csv", text: await file.text() };
  }
  const pages = await extractPdfPages(await file.arrayBuffer());
  return { kind: "pdf", pages };
}

// "past month" lookback window for the pre-import duplicate check, relative
// to an arbitrary ISO date (not "today" — money.ts's isoDaysAgo won't do).
function isoDaysBefore(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Same amount + type, and either description contains the other (after
// normalizing), within the lookback window — good enough to flag for a
// human to confirm, not exact enough to silently skip (unlike the server's
// exact-match import dedup key). A plain substring check, not merchantKey's
// cleanup, since a short parsed description may only appear deep inside an
// existing transaction's fuller stored description.
function findDuplicate(row: ReviewRow, amountMinor: number, existing: Transaction[]): DuplicateMatch | null {
  const rowText = normalizeText(row.description);
  if (!rowText) return null;
  for (const tx of existing) {
    if (tx.type !== row.type || tx.amount !== amountMinor) continue;
    const txText = normalizeText(tx.description ?? "");
    if (!txText) continue;
    if (txText.includes(rowText) || rowText.includes(txText)) {
      return { occurred_on: tx.occurred_on, description: tx.description };
    }
  }
  return null;
}

export default function Import() {
  const { t, locale, categoryLabel } = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [hint, setHint] = useState<StatementAccountHint | null>(null);
  const [accountId, setAccountId] = useState<string>("__new__");
  const [newAccountName, setNewAccountName] = useState("");

  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [result, setResult] = useState<{ inserted: number; skipped: number } | null>(null);
  const [onlyNeedsReview, setOnlyNeedsReview] = useState(false);
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);

  const selectedCount = useMemo(() => rows.filter((r) => r.checked).length, [rows]);
  const needsReviewCount = useMemo(() => rows.filter((r) => r.needsReview).length, [rows]);
  const duplicateCount = useMemo(() => rows.filter((r) => r.duplicateOf).length, [rows]);

  useEffect(() => {
    void api.get<Category[]>("/categories").then(setCategories);
    void api.get<Account[]>("/accounts").then(setAccounts);
  }, []);

  // Cross-check the parsed rows against this account's existing transactions
  // from roughly the past month, so re-imports or a not-yet-settled charge
  // that already posted under another description get flagged before import
  // instead of silently duplicating the ledger. Only re-runs when landing on
  // the review step or switching the target account, not on every row edit.
  useEffect(() => {
    if (step !== "review" || accountId === "__new__" || rows.length === 0) return;
    let cancelled = false;
    const decimalPlaces = accounts.find((a) => a.id === accountId)?.decimal_places ?? 2;
    const dates = rows.map((r) => r.occurred_on).sort();
    const params = new URLSearchParams({
      account_id: accountId,
      from: isoDaysBefore(dates[0], 31),
      to: dates[dates.length - 1],
      limit: "500",
    });
    void api.get<{ items: Transaction[] }>(`/transactions?${params}`).then((res) => {
      if (cancelled) return;
      setRows((prev) =>
        prev.map((row) => {
          const amountMinor = parseToMinor(row.amount, decimalPlaces);
          if (amountMinor === null) return row;
          const duplicateOf = findDuplicate(row, amountMinor, res.items);
          return duplicateOf ? { ...row, duplicateOf, checked: false } : row;
        }),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [step, accountId]);

  const categoryOptions = useMemo(() => {
    const byParent = new Map<string | null, Category[]>();
    for (const c of categories) {
      if (c.archived) continue;
      const list = byParent.get(c.parent_id) ?? [];
      list.push(c);
      byParent.set(c.parent_id, list);
    }
    const build = (kind: "income" | "expense") => {
      const top = (byParent.get(null) ?? []).filter((c) => c.kind === kind);
      const options: { id: string; label: string }[] = [];
      for (const parent of top) {
        options.push({ id: parent.id, label: categoryLabel(parent) });
        for (const child of byParent.get(parent.id) ?? []) {
          options.push({ id: child.id, label: `${categoryLabel(parent)} / ${categoryLabel(child)}` });
        }
      }
      return options.sort((a, b) => a.label.localeCompare(b.label, locale));
    };
    return { income: build("income"), expense: build("expense") };
  }, [categories, categoryLabel, locale]);

  async function handleFile(file: File) {
    setError(null);
    setBusy(true);
    try {
      const importerFile = await readImporterFile(file);
      const importer = detectImporter(importerFile);
      if (!importer) {
        setError(t("import.unsupported"));
        setBusy(false);
        return;
      }
      const parsed = importer.parse(importerFile);
      if (parsed.length === 0) {
        setError(t("import.noTransactionsFound"));
        setBusy(false);
        return;
      }
      const accountHint = importer.accountHint?.(importerFile) ?? null;
      setHint(accountHint);
      setNewAccountName(accountHint?.suggestedName ?? importer.label);

      const matching = accountHint
        ? accounts.find((a) => a.institution === accountHint.institutionId && a.account_ref === accountHint.accountRef)
        : undefined;
      setAccountId(matching?.id ?? "__new__");

      const rules = await api.get<CategoryRule[]>("/categories/rules");
      const miscCategoryId: Record<"income" | "expense", string | null> = {
        expense: categories.find((c) => c.name_key === "cat-misc-other" && !c.archived)?.id ?? null,
        income: categories.find((c) => c.name_key === "cat-income-other" && !c.archived)?.id ?? null,
      };
      const withGuesses = parsed.map<ReviewRow>((p) => {
        const guess = guessCategory(p.description, p.type, categories, rules);
        const categoryId = guess.categoryId ?? miscCategoryId[p.type];
        return {
          ...p,
          categoryId,
          userEdited: false,
          checked: true,
          needsReview: guess.confidence === "needs_check",
          duplicateOf: null,
        };
      });
      setRows(withGuesses);
      setOnlyNeedsReview(false);
      setOnlyDuplicates(false);
      setStep("review");
    } catch {
      setError(t("import.unsupported"));
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) void handleFile(file);
  }

  function updateRowCategory(index: number, categoryId: string) {
    setRows((prev) =>
      prev.map((row, i) =>
        i === index ? { ...row, categoryId: categoryId || null, userEdited: true, needsReview: false } : row,
      ),
    );
  }

  function toggleRowChecked(index: number) {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, checked: !row.checked } : row)));
  }

  function toggleAllChecked(checked: boolean) {
    setRows((prev) => prev.map((row) => ({ ...row, checked })));
  }

  async function confirmImport() {
    setBusy(true);
    setError(null);
    try {
      let resolvedAccountId = accountId;
      if (resolvedAccountId === "__new__") {
        const created = await api.post<{ id: string }>("/accounts", {
          name: newAccountName || hint?.suggestedName || "Account",
          currency_code: hint?.currencyCode ?? "RON",
          institution: hint?.institutionId ?? null,
          account_ref: hint?.accountRef ?? null,
        });
        resolvedAccountId = created.id;
      }
      const account = accounts.find((a) => a.id === resolvedAccountId);
      const decimalPlaces = account?.decimal_places ?? 2;

      const selectedRows = rows.filter((r) => r.checked);
      const transactions = selectedRows.map((r) => ({
        occurred_on: r.occurred_on,
        type: r.type,
        amount: parseToMinor(r.amount, decimalPlaces) ?? 0,
        description: r.description,
        category_id: r.categoryId,
      }));

      const rulePatterns = new Map<string, { pattern: string; kind: "income" | "expense"; category_id: string }>();
      for (const row of selectedRows) {
        if (!row.userEdited || !row.categoryId) continue;
        const pattern = merchantKey(row.description).toUpperCase();
        rulePatterns.set(`${pattern}|${row.type}`, { pattern, kind: row.type, category_id: row.categoryId });
      }

      const res = await api.post<{ inserted: number; skipped: number }>("/transactions/import", {
        account_id: resolvedAccountId,
        transactions,
        rules: [...rulePatterns.values()],
      });
      setResult(res);
      setStep("done");
    } catch {
      setError(t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    setStep("upload");
    setRows([]);
    setResult(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("import.title")}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t("import.subtitle")}</p>
      </div>

      {error && <p className="text-sm text-expense">{error}</p>}

      {step === "upload" && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border bg-surface p-12 text-center"
        >
          <Upload className="size-8 text-ink-muted" aria-hidden />
          <p className="text-sm text-ink-muted">{busy ? t("import.parsing") : t("import.dropHint")}</p>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && void handleFile(e.target.files[0])}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-ink disabled:opacity-50"
          >
            {t("import.chooseFile")}
          </button>
        </div>
      )}

      {step === "review" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm text-ink-muted">{t("import.account")}</span>
                <select
                  className="mt-1 w-full rounded-lg border border-border px-3 py-2"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  <option value="__new__">{t("import.newAccount")}</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              {accountId === "__new__" && (
                <label className="block">
                  <span className="text-sm text-ink-muted">{t("import.accountName")}</span>
                  <input
                    className="mt-1 w-full rounded-lg border border-border px-3 py-2"
                    value={newAccountName}
                    onChange={(e) => setNewAccountName(e.target.value)}
                  />
                </label>
              )}
            </div>
            {hint && (
              <p className="mt-2 text-xs text-ink-muted">
                {t("import.detectedBank")}: {hint.institutionName}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-muted">
              {rows.length} {t("import.foundCount")}
              {" · "}
              {selectedCount} {t("import.selectedCount")}
              {needsReviewCount > 0 && (
                <>
                  {" · "}
                  <span className="text-expense">
                    {needsReviewCount} {t("import.needsCategory")}
                  </span>
                </>
              )}
              {duplicateCount > 0 && (
                <>
                  {" · "}
                  <span className="text-expense">
                    {duplicateCount} {t("import.possibleDuplicates")}
                  </span>
                </>
              )}
            </p>
            <div className="flex items-center gap-3">
              {needsReviewCount > 0 && (
                <label className="flex items-center gap-1.5 text-sm text-ink-muted">
                  <input
                    type="checkbox"
                    checked={onlyNeedsReview}
                    onChange={(e) => setOnlyNeedsReview(e.target.checked)}
                  />
                  {t("import.filterNeedsCategory")}
                </label>
              )}
              {duplicateCount > 0 && (
                <label className="flex items-center gap-1.5 text-sm text-ink-muted">
                  <input
                    type="checkbox"
                    checked={onlyDuplicates}
                    onChange={(e) => setOnlyDuplicates(e.target.checked)}
                  />
                  {t("import.filterDuplicates")}
                </label>
              )}
              <button
                type="button"
                onClick={() => toggleAllChecked(selectedCount < rows.length)}
                className="text-sm font-medium text-brand"
              >
                {selectedCount < rows.length ? t("import.selectAll") : t("import.deselectAll")}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-ink-muted">
                  <th className="px-3 py-2 font-medium">
                    <input
                      type="checkbox"
                      checked={rows.length > 0 && selectedCount === rows.length}
                      ref={(el) => {
                        if (el) el.indeterminate = selectedCount > 0 && selectedCount < rows.length;
                      }}
                      onChange={(e) => toggleAllChecked(e.target.checked)}
                    />
                  </th>
                  <th className="px-3 py-2 font-medium">{t("import.date")}</th>
                  <th className="px-3 py-2 font-medium">{t("import.description")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("import.amount")}</th>
                  <th className="px-3 py-2 font-medium">{t("import.category")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  if (onlyNeedsReview && !row.needsReview) return null;
                  if (onlyDuplicates && !row.duplicateOf) return null;
                  return (
                    <tr key={i} className={`border-b border-border last:border-0 ${row.checked ? "" : "opacity-50"}`}>
                      <td className="px-3 py-2 align-top">
                        <input type="checkbox" checked={row.checked} onChange={() => toggleRowChecked(i)} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 align-top">{row.occurred_on}</td>
                      <td className="max-w-xs px-3 py-2 align-top">
                        {row.description}
                        {row.duplicateOf && (
                          <span
                            className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-surface-alt px-1.5 py-0.5 text-[10px] font-medium text-expense"
                            title={t("import.duplicateOfHint", {
                              date: formatDate(row.duplicateOf.occurred_on, locale),
                              description: row.duplicateOf.description ?? "",
                            })}
                          >
                            <AlertTriangle className="size-3" aria-hidden />
                            {t("import.possibleDuplicate")}
                          </span>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-2 text-right align-top font-medium ${
                          row.type === "income" ? "text-income" : "text-expense"
                        }`}
                      >
                        {row.type === "income" ? "+" : "−"}
                        {row.amount}
                      </td>
                      <td className="px-3 py-2 align-top">
                        <select
                          className={`w-full max-w-[220px] rounded-lg border px-2 py-1 text-xs ${
                            row.needsReview ? "border-expense" : "border-border"
                          }`}
                          value={row.categoryId ?? ""}
                          onChange={(e) => updateRowCategory(i, e.target.value)}
                          disabled={!row.checked}
                        >
                          <option value="">{t("import.selectCategory")}</option>
                          {categoryOptions[row.type].map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
                {onlyNeedsReview && needsReviewCount === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-sm text-ink-muted">
                      {t("import.noNeedsCategoryRows")}
                    </td>
                  </tr>
                )}
                {onlyDuplicates && duplicateCount === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-sm text-ink-muted">
                      {t("import.noDuplicateRows")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={confirmImport}
              disabled={busy || selectedCount === 0 || (accountId === "__new__" && !newAccountName.trim())}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-ink disabled:opacity-50"
            >
              {busy ? t("import.importing") : t("import.confirmImport")}
            </button>
            <button type="button" onClick={startOver} className="rounded-lg border border-border px-4 py-2 text-sm font-medium">
              {t("import.startOver")}
            </button>
          </div>
        </div>
      )}

      {step === "done" && result && (
        <div className="rounded-2xl border border-border bg-surface p-6 text-center">
          <p className="text-lg font-semibold">
            {result.inserted} {t("import.importedCount")}
          </p>
          {result.skipped > 0 && (
            <p className="mt-1 text-sm text-ink-muted">
              {result.skipped} {t("import.skippedCount")}
            </p>
          )}
          <button
            type="button"
            onClick={startOver}
            className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium"
          >
            {t("import.startOver")}
          </button>
        </div>
      )}
    </div>
  );
}
