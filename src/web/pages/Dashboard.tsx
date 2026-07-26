import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useLocale } from "../lib/i18n/context";
import { formatMoney, isoDaysAgo, monthStartISO, todayLocalISO } from "../lib/money";
import CategoryChartGallery from "../components/CategoryChartGallery";
import type { Account } from "../lib/types";

type MoneyTillEndOfMonth = {
  asOfDate: string;
  daysInMonth: number;
  daysElapsed: number;
  daysRemaining: number;
  incomeSoFarMinor: number;
  expenseSoFarMinor: number;
  netSoFarMinor: number;
  avgDailyExpenseMinor: number;
  projectedEndOfMonthMinor: number;
};

type Summary = {
  period: { from: string; to: string; days: number };
  totals: { incomeMinor: number; expenseMinor: number; netMinor: number };
  byCategory: { categoryId: string; name: string; nameKey: string | null; totalMinor: number; avgPerDayMinor: number }[];
  byDay: { date: string; expenseMinor: number }[];
};

type PeriodPreset = "month" | "7d" | "30d" | "custom";

export default function Dashboard() {
  const { t, locale } = useLocale();
  const [preset, setPreset] = useState<PeriodPreset>("month");
  const [from, setFrom] = useState(monthStartISO());
  const [to, setTo] = useState(todayLocalISO());

  const [moneyTillEom, setMoneyTillEom] = useState<MoneyTillEndOfMonth | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [currencyCode, setCurrencyCode] = useState("RON");

  useEffect(() => {
    void api.get<Account[]>("/accounts").then((accounts) => {
      if (accounts[0]) setCurrencyCode(accounts[0].currency_code);
    });
    void api.get<MoneyTillEndOfMonth>("/dashboard/money-till-end-of-month").then(setMoneyTillEom);
  }, []);

  useEffect(() => {
    let effectiveFrom = from;
    let effectiveTo = to;
    if (preset === "month") {
      effectiveFrom = monthStartISO();
      effectiveTo = todayLocalISO();
    } else if (preset === "7d") {
      effectiveFrom = isoDaysAgo(6);
      effectiveTo = todayLocalISO();
    } else if (preset === "30d") {
      effectiveFrom = isoDaysAgo(29);
      effectiveTo = todayLocalISO();
    }
    void api
      .get<Summary>(`/dashboard/summary?from=${effectiveFrom}&to=${effectiveTo}`)
      .then(setSummary);
  }, [preset, from, to]);

  const money = (minor: number) => formatMoney(minor, currencyCode, 2, locale);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold">{t("dashboard.title")}</h1>

      {moneyTillEom && (
        <section className="rounded-2xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-ink-muted">{t("dashboard.moneyTillEndOfMonth")}</h2>
          <p className="mt-1 text-xs text-ink-muted">{t("dashboard.moneyTillEndOfMonthHint")}</p>
          <p
            className={`mt-3 text-4xl font-semibold ${
              moneyTillEom.projectedEndOfMonthMinor >= 0 ? "text-income" : "text-expense"
            }`}
          >
            {money(moneyTillEom.projectedEndOfMonthMinor)}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
            <div>
              <p className="text-ink-muted">{t("dashboard.netSoFar")}</p>
              <p className="font-medium">{money(moneyTillEom.netSoFarMinor)}</p>
            </div>
            <div>
              <p className="text-ink-muted">{t("dashboard.avgDailySpend")}</p>
              <p className="font-medium">{money(moneyTillEom.avgDailyExpenseMinor)}</p>
            </div>
            <div>
              <p className="text-ink-muted">{moneyTillEom.daysRemaining} {t("dashboard.daysRemaining")}</p>
              <p className="font-medium">
                {moneyTillEom.daysElapsed} / {moneyTillEom.daysInMonth}
              </p>
            </div>
          </div>
        </section>
      )}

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
            {t(p === "month" ? "dashboard.thisMonth" : p === "7d" ? "dashboard.last7" : p === "30d" ? "dashboard.last30" : "dashboard.custom")}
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

      {summary && (
        <>
          <section className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-border bg-surface p-4">
              <p className="text-xs text-ink-muted">{t("dashboard.income")}</p>
              <p className="mt-1 text-lg font-semibold text-income">{money(summary.totals.incomeMinor)}</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4">
              <p className="text-xs text-ink-muted">{t("dashboard.expense")}</p>
              <p className="mt-1 text-lg font-semibold text-expense">{money(summary.totals.expenseMinor)}</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4">
              <p className="text-xs text-ink-muted">{t("dashboard.net")}</p>
              <p className="mt-1 text-lg font-semibold">{money(summary.totals.netMinor)}</p>
            </div>
          </section>

          <CategoryChartGallery
            data={summary.byCategory}
            byDay={summary.byDay}
            period={summary.period}
            currencyCode={currencyCode}
          />
        </>
      )}
    </div>
  );
}
