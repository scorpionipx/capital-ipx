import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, List, Star } from "lucide-react";
import { useLocale } from "../lib/i18n/context";
import { formatMoney } from "../lib/money";
import { getFavoriteChart, setFavoriteChart } from "../lib/chartPreference";
import SpendCalendar from "./SpendCalendar";
import CategoryTransactionsModal from "./CategoryTransactionsModal";

type CategoryDatum = {
  categoryId: string;
  name: string;
  nameKey: string | null;
  totalMinor: number;
  avgPerDayMinor: number;
};

type DayDatum = { date: string; expenseMinor: number };

type Props = {
  data: CategoryDatum[];
  byDay: DayDatum[];
  period: { from: string; to: string };
  currencyCode: string;
};

// `stroke` here is a *text*-color utility (not fill) so the SVG ring can pick
// it up via `stroke="currentColor"`; `bg` is for the flat legend swatches.
const CATEGORICAL_CLASSES = [
  { stroke: "text-chart-cat-1", bg: "bg-chart-cat-1" },
  { stroke: "text-chart-cat-2", bg: "bg-chart-cat-2" },
  { stroke: "text-chart-cat-3", bg: "bg-chart-cat-3" },
  { stroke: "text-chart-cat-4", bg: "bg-chart-cat-4" },
  { stroke: "text-chart-cat-5", bg: "bg-chart-cat-5" },
  { stroke: "text-chart-cat-6", bg: "bg-chart-cat-6" },
];
const OTHER_CLASSES = { stroke: "text-ink-muted/55", bg: "bg-ink-muted/55" };

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const SEGMENT_GAP = 3; // arc units, at the 100x100 viewBox scale

// Stable ids (not array index) so a saved favorite still resolves correctly
// if the slide order ever changes.
const SLIDES = [
  { id: "totals", titleKey: "dashboard.spendingByCategory" },
  { id: "share", titleKey: "dashboard.spendingShare" },
  { id: "avgPerDay", titleKey: "dashboard.avgPerDayByCategory" },
  { id: "calendar", titleKey: "dashboard.spendCalendar" },
] as const;

function BarRow({
  label,
  valueMinor,
  maxValueMinor,
  money,
  suffix,
  onLabelClick,
}: {
  label: string;
  valueMinor: number;
  maxValueMinor: number;
  money: (m: number) => string;
  suffix?: string;
  onLabelClick?: () => void;
}) {
  const pct = maxValueMinor > 0 ? (valueMinor / maxValueMinor) * 100 : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        {onLabelClick ? (
          <button
            type="button"
            onClick={onLabelClick}
            className="flex items-center gap-1.5 text-left hover:text-brand hover:underline"
          >
            <List className="size-3.5 shrink-0" aria-hidden />
            {label}
          </button>
        ) : (
          <span>{label}</span>
        )}
        <span className="font-medium">
          {money(valueMinor)} {suffix && <span className="text-ink-muted">{suffix}</span>}
        </span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-surface-alt">
        <div className="h-2 rounded-full bg-brand" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function DonutSlide({ data, money, total }: { data: CategoryDatum[]; money: (m: number) => string; total: number }) {
  const { t, categoryLabel } = useLocale();
  const [hovered, setHovered] = useState<string | null>(null);

  const segments = useMemo(() => {
    const sorted = [...data].sort((a, b) => b.totalMinor - a.totalMinor);
    const top = sorted.slice(0, 6);
    const rest = sorted.slice(6);
    const restTotal = rest.reduce((sum, c) => sum + c.totalMinor, 0);
    const items = top.map((c, i) => ({
      id: c.categoryId,
      label: categoryLabel({ name: c.name, name_key: c.nameKey }),
      value: c.totalMinor,
      ...CATEGORICAL_CLASSES[i],
    }));
    if (restTotal > 0) {
      items.push({ id: "__other__", label: t("dashboard.otherCategories"), value: restTotal, ...OTHER_CLASSES });
    }
    return items;
  }, [data, categoryLabel, t]);

  const arcs = useMemo(() => {
    const n = segments.length;
    const gap = n > 1 ? SEGMENT_GAP : 0;
    const drawable = Math.max(0, CIRCUMFERENCE - gap * n);
    let cumulative = 0;
    return segments.map((s) => {
      const length = total > 0 ? (s.value / total) * drawable : 0;
      const offset = -cumulative;
      cumulative += length + gap;
      return { ...s, length, offset };
    });
  }, [segments, total]);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-center">
      <div className="relative size-48 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r={RADIUS} className="fill-none stroke-surface-alt" strokeWidth="16" />
          {arcs.map((arc) => (
            <circle
              key={arc.id}
              cx="50"
              cy="50"
              r={RADIUS}
              className={`fill-none ${arc.stroke} transition-opacity`}
              style={{ opacity: hovered && hovered !== arc.id ? 0.35 : 1 }}
              stroke="currentColor"
              strokeWidth="16"
              strokeDasharray={`${arc.length} ${CIRCUMFERENCE - arc.length}`}
              strokeDashoffset={arc.offset}
              onMouseEnter={() => setHovered(arc.id)}
              onMouseLeave={() => setHovered(null)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs text-ink-muted">{t("dashboard.total")}</span>
          <span className="text-lg font-semibold">{money(total)}</span>
        </div>
      </div>
      <ul className="w-full max-w-xs space-y-1.5">
        {arcs.map((arc) => (
          <li
            key={arc.id}
            onMouseEnter={() => setHovered(arc.id)}
            onMouseLeave={() => setHovered(null)}
            className={`flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-sm transition-opacity ${
              hovered && hovered !== arc.id ? "opacity-50" : ""
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <span className={`size-2.5 shrink-0 rounded-full ${arc.bg}`} aria-hidden />
              <span className="truncate">{arc.label}</span>
            </span>
            <span className="shrink-0 text-ink-muted">
              {money(arc.value)} · {total > 0 ? Math.round((arc.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function CategoryChartGallery({ data, byDay, period, currencyCode }: Props) {
  const { t, locale, categoryLabel } = useLocale();
  const [favoriteId, setFavoriteIdState] = useState<string | null>(() => getFavoriteChart());
  const [slide, setSlide] = useState<number>(() => {
    const idx = SLIDES.findIndex((s) => s.id === getFavoriteChart());
    return idx >= 0 ? idx : 0;
  });
  const [openCategory, setOpenCategory] = useState<{ id: string; label: string } | null>(null);

  const money = (minor: number) => formatMoney(minor, currencyCode, 2, locale);
  const total = useMemo(() => data.reduce((sum, c) => sum + c.totalMinor, 0), [data]);
  const maxTotal = useMemo(() => Math.max(1, ...data.map((c) => c.totalMinor)), [data]);
  const maxAvg = useMemo(() => Math.max(1, ...data.map((c) => c.avgPerDayMinor)), [data]);

  const isFavorite = favoriteId === SLIDES[slide].id;
  function toggleFavorite() {
    const next = isFavorite ? null : SLIDES[slide].id;
    setFavoriteIdState(next);
    setFavoriteChart(next);
  }

  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-semibold text-ink-muted">{t(SLIDES[slide].titleKey)}</h2>
          <button
            type="button"
            onClick={toggleFavorite}
            aria-label={t(isFavorite ? "dashboard.unmarkFavorite" : "dashboard.markFavorite")}
            aria-pressed={isFavorite}
            className="rounded-lg p-1 text-ink-muted hover:bg-surface-raised hover:text-brand"
          >
            <Star className={`size-3.5 ${isFavorite ? "fill-brand text-brand" : ""}`} />
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSlide((s) => (s - 1 + SLIDES.length) % SLIDES.length)}
            aria-label={t("dashboard.previousChart")}
            className="rounded-lg p-1 text-ink-muted hover:bg-surface-raised hover:text-ink"
          >
            <ChevronLeft className="size-4" />
          </button>
          {SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSlide(i)}
              aria-label={t("dashboard.goToChart", { n: i + 1 })}
              className={`size-1.5 rounded-full ${i === slide ? "bg-brand" : "bg-border"}`}
            />
          ))}
          <button
            type="button"
            onClick={() => setSlide((s) => (s + 1) % SLIDES.length)}
            aria-label={t("dashboard.nextChart")}
            className="rounded-lg p-1 text-ink-muted hover:bg-surface-raised hover:text-ink"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      {slide === 3 ? (
        <div className="mt-4">
          <SpendCalendar byDay={byDay} from={period.from} to={period.to} currencyCode={currencyCode} />
        </div>
      ) : data.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">{t("dashboard.noData")}</p>
      ) : slide === 0 ? (
        <div className="mt-4 space-y-3">
          {data.map((c) => (
            <BarRow
              key={c.categoryId}
              label={categoryLabel({ name: c.name, name_key: c.nameKey })}
              valueMinor={c.totalMinor}
              maxValueMinor={maxTotal}
              money={money}
            />
          ))}
        </div>
      ) : slide === 1 ? (
        <div className="mt-4">
          <DonutSlide data={data} money={money} total={total} />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {data.map((c) => {
            const label = categoryLabel({ name: c.name, name_key: c.nameKey });
            return (
              <BarRow
                key={c.categoryId}
                label={label}
                valueMinor={c.avgPerDayMinor}
                maxValueMinor={maxAvg}
                money={money}
                suffix={t("dashboard.perDay")}
                onLabelClick={() => setOpenCategory({ id: c.categoryId, label })}
              />
            );
          })}
        </div>
      )}

      {openCategory && (
        <CategoryTransactionsModal
          categoryId={openCategory.id}
          categoryLabel={openCategory.label}
          from={period.from}
          to={period.to}
          onClose={() => setOpenCategory(null)}
        />
      )}
    </section>
  );
}
