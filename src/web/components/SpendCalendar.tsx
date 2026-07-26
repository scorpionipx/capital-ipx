import { useMemo } from "react";
import { useLocale } from "../lib/i18n/context";
import { formatMoney } from "../lib/money";

type DayDatum = { date: string; expenseMinor: number };

type Props = {
  byDay: DayDatum[];
  from: string;
  to: string;
  currencyCode: string;
};

const LOCALE_TAG: Record<"ro" | "en", string> = { ro: "ro-RO", en: "en-US" };

function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function monthsBetween(from: Date, to: Date): { year: number; month: number }[] {
  const months: { year: number; month: number }[] = [];
  let y = from.getFullYear();
  let m = from.getMonth();
  const endY = to.getFullYear();
  const endM = to.getMonth();
  while (y < endY || (y === endY && m <= endM)) {
    months.push({ year: y, month: m });
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }
  return months;
}

function buildMonthWeeks(year: number, month: number): (Date | null)[][] {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Week starts Monday: JS getDay() is 0=Sun..6=Sat, shift so 0=Mon..6=Sun.
  const startOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const cells: (Date | null)[] = Array(startOffset).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

function fullAmount(minor: number, locale: "ro" | "en"): string {
  const major = minor / 100;
  return new Intl.NumberFormat(LOCALE_TAG[locale], { maximumFractionDigits: 0 }).format(major);
}

export default function SpendCalendar({ byDay, from, to, currencyCode }: Props) {
  const { t, locale } = useLocale();
  const localeTag = LOCALE_TAG[locale];
  const money = (minor: number) => formatMoney(minor, currencyCode, 2, locale);

  const byDayMap = useMemo(() => new Map(byDay.map((d) => [d.date, d.expenseMinor])), [byDay]);
  const maxValue = useMemo(() => Math.max(0, ...byDay.map((d) => d.expenseMinor)), [byDay]);

  const months = useMemo(() => monthsBetween(parseISO(from), parseISO(to)), [from, to]);

  const weekdayLabels = useMemo(() => {
    const monday = new Date(2024, 0, 1); // a known Monday
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return new Intl.DateTimeFormat(localeTag, { weekday: "short" }).format(d);
    });
  }, [localeTag]);

  return (
    <div className="space-y-6">
      {months.map(({ year, month }) => (
        <div key={`${year}-${month}`}>
          <h3 className="mb-2 text-xs font-medium text-ink-muted">
            {new Intl.DateTimeFormat(localeTag, { month: "long", year: "numeric" }).format(new Date(year, month, 1))}
          </h3>
          <div className="grid grid-cols-7 gap-1">
            {weekdayLabels.map((label) => (
              <div key={label} className="text-center text-[10px] text-ink-muted">
                {label}
              </div>
            ))}
          </div>
          {buildMonthWeeks(year, month).map((week, wi) => (
            <div key={wi} className="mt-1 grid grid-cols-7 gap-1">
              {week.map((date, di) => {
                if (!date) return <div key={di} className="aspect-square" />;
                const dateISO = toISO(date);
                const inRange = dateISO >= from && dateISO <= to;
                if (!inRange) {
                  return (
                    <div key={di} className="aspect-square rounded-md p-1 text-[10px] text-ink-muted/40">
                      {date.getDate()}
                    </div>
                  );
                }
                const amountMinor = byDayMap.get(dateISO) ?? 0;
                const pct = maxValue > 0 ? Math.min(100, Math.round((amountMinor / maxValue) * 100)) : 0;
                return (
                  <div
                    key={di}
                    title={`${dateISO}: ${money(amountMinor)}`}
                    className="aspect-square overflow-hidden rounded-md border border-border p-1"
                    style={{
                      background: `color-mix(in oklch, color-mix(in oklch, var(--color-expense) ${pct}%, var(--color-income) ${100 - pct}%) 40%, var(--color-surface))`,
                    }}
                  >
                    <div className="text-[10px] text-ink-muted">{date.getDate()}</div>
                    <div className="mt-0.5 text-[9px] leading-tight font-medium break-words text-ink">
                      {fullAmount(amountMinor, locale)}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ))}

      <div className="flex items-center gap-2 text-xs text-ink-muted">
        <span>{t("dashboard.lowSpend")}</span>
        <span
          className="h-2 w-24 rounded-full"
          style={{ background: "linear-gradient(to right in oklch, var(--color-income), var(--color-expense))" }}
        />
        <span>{t("dashboard.highSpend")}</span>
      </div>
    </div>
  );
}
