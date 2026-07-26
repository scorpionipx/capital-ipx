// Money helpers. Amounts are integer minor units everywhere; these convert
// to/from display strings without ever using floats.

// "12.34" / "12,34" / "12" → minor units (1234), or null if invalid.
export function parseToMinor(input: string, decimalPlaces: number): number | null {
  const m = input.trim().match(/^(\d{1,15})(?:[.,](\d+))?$/);
  if (!m) return null;
  const frac = m[2] ?? "";
  if (frac.length > decimalPlaces) return null;
  const minor =
    Number(m[1]) * 10 ** decimalPlaces + Number(frac.padEnd(decimalPlaces, "0") || "0");
  return Number.isSafeInteger(minor) && minor >= 0 ? minor : null;
}

const LOCALE_TAG: Record<"ro" | "en", string> = { ro: "ro-RO", en: "en-US" };

export function formatMoney(
  minor: number,
  currencyCode: string,
  decimalPlaces = 2,
  locale: "ro" | "en" = "ro",
): string {
  const major = minor / 10 ** decimalPlaces;
  return new Intl.NumberFormat(LOCALE_TAG[locale], {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: Math.min(decimalPlaces, 2),
  }).format(major);
}

// Today's date (YYYY-MM-DD) in the browser's local timezone.
export function todayLocalISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function monthStartISO(): string {
  return todayLocalISO().slice(0, 8) + "01";
}

export function monthEndISO(): string {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
}

// Minor units (e.g. 1234) → editable input string (e.g. "12.34").
export function minorToInputString(minor: number, decimalPlaces: number): string {
  return (minor / 10 ** decimalPlaces).toFixed(decimalPlaces);
}

export function formatDate(isoDate: string, locale: "ro" | "en" = "ro"): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${isoDate}T12:00:00`));
}
