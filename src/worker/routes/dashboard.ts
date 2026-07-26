import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { AppEnv } from "../types";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const querySchema = z.object({
  from: z.string().regex(ISO_DATE).optional(),
  to: z.string().regex(ISO_DATE).optional(),
});

function todayInTimezone(timeZone: string): string {
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function daysBetween(fromISO: string, toISO: string): number {
  const from = Date.parse(`${fromISO}T00:00:00Z`);
  const to = Date.parse(`${toISO}T00:00:00Z`);
  return Math.max(1, Math.round((to - from) / 86_400_000) + 1);
}

const dashboard = new Hono<AppEnv>();

// "Money till the end of month": net income minus expenses so far this
// month, projected forward to month-end assuming spending continues at the
// same average daily rate observed so far. Always about the CURRENT month in
// the user's own timezone, independent of the period selector below.
dashboard.get("/money-till-end-of-month", async (c) => {
  const user = c.get("user");
  const today = todayInTimezone(user.timezone || "UTC");
  const [year, month, dayStr] = today.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const daysElapsed = dayStr;
  const daysRemaining = daysInMonth - daysElapsed;

  const totals = await c.env.DB.prepare(
    `SELECT
       COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
       COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
     FROM transactions
     WHERE user_id = ?1 AND occurred_on >= ?2 AND occurred_on <= ?3`,
  )
    .bind(user.id, monthStart, today)
    .first<{ income: number; expense: number }>();

  const incomeSoFar = totals?.income ?? 0;
  const expenseSoFar = totals?.expense ?? 0;
  const netSoFar = incomeSoFar - expenseSoFar;
  const avgDailyExpense = daysElapsed > 0 ? Math.round(expenseSoFar / daysElapsed) : 0;
  const projectedRemainingExpense = avgDailyExpense * daysRemaining;
  const projectedEndOfMonth = netSoFar - projectedRemainingExpense;

  return c.json({
    asOfDate: today,
    monthStart,
    daysInMonth,
    daysElapsed,
    daysRemaining,
    incomeSoFarMinor: incomeSoFar,
    expenseSoFarMinor: expenseSoFar,
    netSoFarMinor: netSoFar,
    avgDailyExpenseMinor: avgDailyExpense,
    projectedEndOfMonthMinor: projectedEndOfMonth,
  });
});

// Totals + average spend/day per category over a user-selected period.
dashboard.get("/summary", zValidator("query", querySchema), async (c) => {
  const user = c.get("user");
  const today = todayInTimezone(user.timezone || "UTC");
  const monthStart = today.slice(0, 8) + "01";
  const from = c.req.valid("query").from ?? monthStart;
  const to = c.req.valid("query").to ?? today;
  const days = daysBetween(from, to);

  const [totals, byCategory, byDay] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
         COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense
       FROM transactions
       WHERE user_id = ?1 AND occurred_on >= ?2 AND occurred_on <= ?3`,
    )
      .bind(user.id, from, to)
      .first<{ income: number; expense: number }>(),
    c.env.DB.prepare(
      `SELECT cat.id AS category_id, cat.name, cat.name_key, cat.kind,
              SUM(t.amount) AS total_minor
       FROM transactions t
       JOIN categories cat ON cat.id = t.category_id
       WHERE t.user_id = ?1 AND t.type = 'expense' AND t.occurred_on >= ?2 AND t.occurred_on <= ?3
       GROUP BY cat.id
       ORDER BY total_minor DESC`,
    )
      .bind(user.id, from, to)
      .all<{ category_id: string; name: string; name_key: string | null; kind: string; total_minor: number }>(),
    c.env.DB.prepare(
      `SELECT occurred_on AS date, SUM(amount) AS total_minor
       FROM transactions
       WHERE user_id = ?1 AND type = 'expense' AND occurred_on >= ?2 AND occurred_on <= ?3
       GROUP BY occurred_on`,
    )
      .bind(user.id, from, to)
      .all<{ date: string; total_minor: number }>(),
  ]);

  return c.json({
    period: { from, to, days },
    totals: {
      incomeMinor: totals?.income ?? 0,
      expenseMinor: totals?.expense ?? 0,
      netMinor: (totals?.income ?? 0) - (totals?.expense ?? 0),
    },
    byCategory: byCategory.results.map((row) => ({
      categoryId: row.category_id,
      name: row.name,
      nameKey: row.name_key,
      kind: row.kind,
      totalMinor: row.total_minor,
      avgPerDayMinor: Math.round(row.total_minor / days),
    })),
    byDay: byDay.results.map((row) => ({ date: row.date, expenseMinor: row.total_minor })),
  });
});

export default dashboard;
