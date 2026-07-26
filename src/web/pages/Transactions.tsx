import { useEffect, useMemo, useState } from "react";
import { Pencil, Trash2, X, Check } from "lucide-react";
import { api } from "../lib/api";
import { useLocale } from "../lib/i18n/context";
import { formatMoney, isoDaysAgo, minorToInputString, monthEndISO, monthStartISO, parseToMinor, todayLocalISO } from "../lib/money";
import type { Account, Category, Transaction } from "../lib/types";

type PeriodPreset = "month" | "7d" | "30d" | "custom";
type TypeFilter = "" | "income" | "expense";

type EditDraft = {
  occurred_on: string;
  description: string;
  amount: string;
  type: "income" | "expense";
  categoryId: string | null;
};

const PAGE_SIZE = 100;

export default function Transactions() {
  const { t, locale, categoryLabel } = useLocale();

  const [preset, setPreset] = useState<PeriodPreset>("month");
  const [from, setFrom] = useState(monthStartISO());
  const [to, setTo] = useState(monthEndISO());
  const [accountId, setAccountId] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("");
  const [descriptionInput, setDescriptionInput] = useState("");
  const [amountMinInput, setAmountMinInput] = useState("");
  const [amountMaxInput, setAmountMaxInput] = useState("");
  const [debounced, setDebounced] = useState({ description: "", amountMin: "", amountMax: "" });

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [rows, setRows] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    void api.get<Account[]>("/accounts").then(setAccounts);
    void api.get<Category[]>("/categories").then(setCategories);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced({
        description: descriptionInput.trim(),
        amountMin: amountMinInput.trim(),
        amountMax: amountMaxInput.trim(),
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [descriptionInput, amountMinInput, amountMaxInput]);

  const effectivePeriod = useMemo(() => {
    if (preset === "month") return { from: monthStartISO(), to: monthEndISO() };
    if (preset === "7d") return { from: isoDaysAgo(6), to: todayLocalISO() };
    if (preset === "30d") return { from: isoDaysAgo(29), to: todayLocalISO() };
    return { from, to };
  }, [preset, from, to]);

  async function load(offset: number) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        from: effectivePeriod.from,
        to: effectivePeriod.to,
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (accountId) params.set("account_id", accountId);
      if (categoryFilter) params.set("category_id", categoryFilter);
      if (typeFilter) params.set("type", typeFilter);
      if (debounced.description) params.set("q", debounced.description);
      const amountMin = debounced.amountMin ? parseToMinor(debounced.amountMin, 2) : null;
      if (amountMin !== null) params.set("amount_min", String(amountMin));
      const amountMax = debounced.amountMax ? parseToMinor(debounced.amountMax, 2) : null;
      if (amountMax !== null) params.set("amount_max", String(amountMax));

      const res = await api.get<{ items: Transaction[]; total: number }>(`/transactions?${params}`);
      setRows((prev) => (offset === 0 ? res.items : [...prev, ...res.items]));
      setTotal(res.total);
    } catch {
      setError(t("common.error"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(0);
    setEditingId(null);
    setConfirmingDeleteId(null);
    setSelectedIds(new Set());
    setConfirmingBulkDelete(false);
  }, [
    effectivePeriod.from,
    effectivePeriod.to,
    accountId,
    categoryFilter,
    typeFilter,
    debounced.description,
    debounced.amountMin,
    debounced.amountMax,
  ]);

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

  function startEdit(row: Transaction) {
    setConfirmingDeleteId(null);
    setEditingId(row.id);
    setDraft({
      occurred_on: row.occurred_on,
      description: row.description ?? "",
      amount: minorToInputString(row.amount, row.decimal_places),
      type: row.type,
      categoryId: row.category_id,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(null);
  }

  function changeDraftType(nextType: "income" | "expense") {
    setDraft((prev) => (prev ? { ...prev, type: nextType, categoryId: null } : prev));
  }

  async function saveEdit(row: Transaction) {
    if (!draft) return;
    const amountMinor = parseToMinor(draft.amount, row.decimal_places);
    if (amountMinor === null || amountMinor <= 0) {
      setError(t("common.error"));
      return;
    }
    setBusyId(row.id);
    setError(null);
    try {
      await api.patch(`/transactions/${row.id}`, {
        occurred_on: draft.occurred_on,
        description: draft.description.trim() || null,
        amount: amountMinor,
        type: draft.type,
        category_id: draft.categoryId,
      });
      setEditingId(null);
      setDraft(null);
      await load(0);
    } catch {
      setError(t("common.error"));
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await api.delete(`/transactions/${id}`);
      setConfirmingDeleteId(null);
      await load(0);
    } catch {
      setError(t("common.error"));
    } finally {
      setBusyId(null);
    }
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll(checked: boolean) {
    setSelectedIds(checked ? new Set(rows.map((r) => r.id)) : new Set());
  }

  async function bulkDelete() {
    if (selectedIds.size === 0) return;
    setBulkBusy(true);
    setError(null);
    try {
      await api.post("/transactions/bulk-delete", { ids: [...selectedIds] });
      setSelectedIds(new Set());
      setConfirmingBulkDelete(false);
      await load(0);
    } catch {
      setError(t("common.error"));
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t("transactions.title")}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t("transactions.subtitle")}</p>
      </div>

      {error && <p className="text-sm text-expense">{error}</p>}

      <section className="flex flex-wrap items-center gap-2">
        {(["month", "7d", "30d", "custom"] as PeriodPreset[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPreset(p)}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${
              preset === p ? "border-brand bg-brand text-brand-ink" : "border-border hover:bg-surface-raised"
            }`}
          >
            {t(
              p === "month"
                ? "dashboard.thisMonth"
                : p === "7d"
                  ? "dashboard.last7"
                  : p === "30d"
                    ? "dashboard.last30"
                    : "dashboard.custom",
            )}
          </button>
        ))}
        {preset === "custom" && (
          <span className="flex items-center gap-2 text-sm">
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-border px-2 py-1" />
            <span className="text-ink-muted">{t("dashboard.to")}</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-border px-2 py-1" />
          </span>
        )}
      </section>

      {selectedIds.size > 0 && (
        <section className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-raised px-3 py-2">
          <span className="text-sm font-medium">
            {selectedIds.size} {t("import.selectedCount")}
          </span>
          {confirmingBulkDelete ? (
            <span className="flex items-center gap-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={bulkDelete}
                className="rounded-lg bg-expense px-3 py-1 text-sm font-medium text-white disabled:opacity-50"
              >
                {t("common.confirm")}
              </button>
              <button type="button" onClick={() => setConfirmingBulkDelete(false)} className="text-sm text-ink-muted">
                {t("common.cancel")}
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingBulkDelete(true)}
              className="flex items-center gap-1 rounded-lg border border-expense px-3 py-1 text-sm font-medium text-expense"
            >
              <Trash2 className="size-4" /> {t("transactions.deleteSelected")}
            </button>
          )}
          <button type="button" onClick={() => setSelectedIds(new Set())} className="text-sm text-ink-muted">
            {t("transactions.clearSelection")}
          </button>
        </section>
      )}

      <p className="text-sm text-ink-muted">
        {rows.length} / {total} {t("import.foundCount")}
      </p>

      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-ink-muted">
              <th className="px-3 py-2 font-medium">
                <input
                  type="checkbox"
                  checked={rows.length > 0 && selectedIds.size === rows.length}
                  ref={(el) => {
                    if (el) el.indeterminate = selectedIds.size > 0 && selectedIds.size < rows.length;
                  }}
                  onChange={(e) => toggleSelectAll(e.target.checked)}
                />
              </th>
              <th className="px-3 py-2 font-medium">{t("import.date")}</th>
              <th className="px-3 py-2 font-medium">{t("import.description")}</th>
              <th className="px-3 py-2 font-medium">{t("import.account")}</th>
              <th className="px-3 py-2 font-medium">{t("import.category")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("import.amount")}</th>
              <th className="px-3 py-2 font-medium" />
            </tr>
            <tr className="border-b border-border bg-surface-alt/50 text-left">
              <th className="px-3 py-2" />
              <th className="px-3 py-2 text-xs font-normal text-ink-muted">{t("transactions.filteredByPeriod")}</th>
              <th className="px-3 py-2">
                <input
                  type="text"
                  value={descriptionInput}
                  onChange={(e) => setDescriptionInput(e.target.value)}
                  placeholder={t("transactions.searchPlaceholder")}
                  className="w-full min-w-[9rem] rounded-lg border border-border bg-surface px-2 py-1 text-xs"
                />
              </th>
              <th className="px-3 py-2">
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full max-w-[160px] rounded-lg border border-border bg-surface px-2 py-1 text-xs"
                >
                  <option value="">{t("transactions.allAccounts")}</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </th>
              <th className="px-3 py-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full max-w-[200px] rounded-lg border border-border bg-surface px-2 py-1 text-xs"
                >
                  <option value="">{t("transactions.allCategories")}</option>
                  <optgroup label={t("dashboard.expense")}>
                    {categoryOptions.expense.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t("dashboard.income")}>
                    {categoryOptions.income.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </th>
              <th className="px-3 py-2">
                <div className="flex flex-col items-end gap-1">
                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                    className="w-full max-w-[130px] rounded-lg border border-border bg-surface px-2 py-1 text-xs"
                  >
                    <option value="">{t("transactions.allTypes")}</option>
                    <option value="expense">{t("dashboard.expense")}</option>
                    <option value="income">{t("dashboard.income")}</option>
                  </select>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={amountMinInput}
                      onChange={(e) => setAmountMinInput(e.target.value)}
                      placeholder={t("transactions.amountMin")}
                      className="w-16 rounded-lg border border-border bg-surface px-2 py-1 text-right text-xs"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={amountMaxInput}
                      onChange={(e) => setAmountMaxInput(e.target.value)}
                      placeholder={t("transactions.amountMax")}
                      className="w-16 rounded-lg border border-border bg-surface px-2 py-1 text-right text-xs"
                    />
                  </div>
                </div>
              </th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isEditing = editingId === row.id;
              const isDimmed = editingId !== null && !isEditing;
              return (
                <tr
                  key={row.id}
                  className={`border-b border-border last:border-0 ${isDimmed ? "opacity-40" : ""}`}
                >
                  <td className="px-3 py-2 align-top">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(row.id)}
                      disabled={editingId !== null}
                      onChange={() => toggleSelected(row.id)}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 align-top">
                    {isEditing && draft ? (
                      <input
                        type="date"
                        value={draft.occurred_on}
                        onChange={(e) => setDraft({ ...draft, occurred_on: e.target.value })}
                        className="w-36 rounded-lg border border-border px-2 py-1 text-xs"
                      />
                    ) : (
                      row.occurred_on
                    )}
                  </td>
                  <td className="max-w-xs px-3 py-2 align-top">
                    {isEditing && draft ? (
                      <input
                        type="text"
                        value={draft.description}
                        onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                        className="w-full min-w-[10rem] rounded-lg border border-border px-2 py-1 text-xs"
                      />
                    ) : (
                      row.description
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 align-top text-ink-muted">{row.account_name}</td>
                  <td className="px-3 py-2 align-top">
                    {isEditing && draft ? (
                      <div className="flex flex-col gap-1">
                        <select
                          value={draft.type}
                          onChange={(e) => changeDraftType(e.target.value as "income" | "expense")}
                          className="w-full max-w-[220px] rounded-lg border border-border px-2 py-1 text-xs"
                        >
                          <option value="expense">{t("dashboard.expense")}</option>
                          <option value="income">{t("dashboard.income")}</option>
                        </select>
                        <select
                          value={draft.categoryId ?? ""}
                          onChange={(e) => setDraft({ ...draft, categoryId: e.target.value || null })}
                          className="w-full max-w-[220px] rounded-lg border border-border px-2 py-1 text-xs"
                        >
                          <option value="">{t("import.selectCategory")}</option>
                          {categoryOptions[draft.type].map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : row.category_id ? (
                      categoryLabel({ name: row.category_name ?? "", name_key: row.category_name_key })
                    ) : (
                      <span className="text-ink-muted">{t("import.selectCategory")}</span>
                    )}
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-2 text-right align-top font-medium ${
                      (isEditing && draft ? draft.type : row.type) === "income" ? "text-income" : "text-expense"
                    }`}
                  >
                    {isEditing && draft ? (
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.amount}
                        onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                        className="w-24 rounded-lg border border-border px-2 py-1 text-right text-xs"
                      />
                    ) : (
                      <>
                        {row.type === "income" ? "+" : "−"}
                        {formatMoney(row.amount, row.currency_code, row.decimal_places, locale)}
                      </>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 align-top">
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === row.id}
                          onClick={() => saveEdit(row)}
                          className="text-brand hover:opacity-80 disabled:opacity-50"
                          title={t("common.save")}
                        >
                          <Check className="size-4" />
                        </button>
                        <button type="button" onClick={cancelEdit} className="text-ink-muted hover:text-ink" title={t("common.cancel")}>
                          <X className="size-4" />
                        </button>
                      </div>
                    ) : confirmingDeleteId === row.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === row.id}
                          onClick={() => confirmDelete(row.id)}
                          className="text-xs font-medium text-expense disabled:opacity-50"
                        >
                          {t("common.confirm")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingDeleteId(null)}
                          className="text-xs font-medium text-ink-muted"
                        >
                          {t("common.cancel")}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => startEdit(row)} className="text-ink-muted hover:text-brand" title={t("common.edit")}>
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingDeleteId(row.id)}
                          className="text-ink-muted hover:text-expense"
                          title={t("common.delete")}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && !loading && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-sm text-ink-muted">
                  {t("transactions.empty")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {rows.length < total && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loading}
            onClick={() => load(rows.length)}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {loading ? t("common.loading") : t("transactions.loadMore")}
          </button>
        </div>
      )}
    </div>
  );
}
