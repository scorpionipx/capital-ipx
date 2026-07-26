import { BANK_BRANDS } from "../bank-brand";
import type { ImporterFile, StatementAccountHint } from "./types";

function fileText(file: ImporterFile): string {
  if (file.kind === "csv") return file.text;
  return file.pages
    .slice(0, 2)
    .map((page) => page.items.map((item) => item.str).join(" "))
    .join(" ");
}

function inferCurrencyCode(file: ImporterFile): string {
  const text = fileText(file).toUpperCase();
  const accountCurrency =
    text.match(/\bVALUTA\s+CONT(?:\s+\S+){0,5}\s+(RON|EUR|USD)\b/)?.[1] ??
    text.match(/\bCONT\s+\d*(RON|EUR|USD)[A-Z0-9]*\b/)?.[1] ??
    text.match(/\bRO\d{2}[A-Z]{4}(RON|EUR|USD)[A-Z0-9]*\b/)?.[1];
  if (accountCurrency) return accountCurrency;

  const scores = {
    RON: (text.match(/\bRON\b|\bLEI\b|\bLEU\b/g) ?? []).length,
    EUR: (text.match(/\bEUR\b/g) ?? []).length,
    USD: (text.match(/\bUSD\b|\bUS DOLLAR/g) ?? []).length,
  };
  const winner = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (winner && winner[1] > 0) return winner[0];
  return "RON";
}

function inferAccountRef(file: ImporterFile): string | null {
  const text = fileText(file)
    .toUpperCase()
    .replace(/\s+/g, " ");
  const compact = text.replace(/\s+/g, "");
  const iban = compact.match(/\bRO\d{2}[A-Z]{4}[A-Z0-9]{16}\b/)?.[0];
  if (iban) return iban;

  const account = text.match(/\bCONT\s+([A-Z0-9]{8,34})\b/)?.[1];
  return account ?? null;
}

export function statementAccountHint(
  file: ImporterFile,
  institutionId: keyof typeof BANK_BRANDS,
): StatementAccountHint {
  const brand = BANK_BRANDS[institutionId];
  return {
    institutionId: brand.id,
    institutionName: brand.name,
    suggestedName: brand.name,
    currencyCode: inferCurrencyCode(file),
    accountRef: inferAccountRef(file),
  };
}
