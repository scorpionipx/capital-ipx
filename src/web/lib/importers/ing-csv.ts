import type { Importer, ImporterFile, ParsedTransaction } from "./types";
import { statementAccountHint } from "./account-hints";
import { cleanDetail, toAmount, toISO } from "./ing-pdf";

// ING Bank Romania CSV export of the same "Extras de cont" as ing-pdf.
//
// The CSV mirrors the PDF's visual layout page by page: repeated account
// header blocks, a table header row per page, signature footers between
// pages, and — the trap — column positions that shift from page to page (the
// title/details cell is column 3 in one section and column 4 in another). So
// column positions are re-learned from every "Data ... Detalii tranzactie ...
// Debit ... Credit" header row; data cells sit one column LEFT of their
// header label (converter quirk, consistent across the file). A transaction
// row has a long Romanian date in the Data column and its amount in Debit or
// Credit; detail rows have only the Detalii column filled, which also
// excludes the signature/"Sold" rows. Quoted cells may contain embedded
// newlines (the address block), so rows come from a real CSV scan, not from
// splitting on line breaks.

// Romanian number format: 1.234,56
const AMOUNT = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;

// Minimal RFC 4180 scanner: quoted cells, "" escapes, newlines inside quotes.
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const endRow = () => {
    row.push(cell.trim());
    cell = "";
    if (row.some((c) => c !== "")) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      endRow();
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) endRow();
  return rows;
}

type Cols = { data: number; detail: number; debit: number; credit: number };

function headerCols(row: string[]): Cols | null {
  const data = row.indexOf("Data");
  const detail = row.indexOf("Detalii tranzactie");
  const debit = row.indexOf("Debit");
  const credit = row.indexOf("Credit");
  if (data === -1 || detail === -1 || debit === -1 || credit === -1) return null;
  // Data cells are one column left of the header labels.
  return { data: data - 1, detail: detail - 1, debit: debit - 1, credit: credit - 1 };
}

function parseRows(rows: string[][]): ParsedTransaction[] {
  const out: ParsedTransaction[] = [];
  let cols: Cols | null = null;
  let current: ParsedTransaction | null = null;
  let details: string[] = [];

  const flush = () => {
    if (!current) return;
    current.description = [current.description, cleanDetail(details)]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 300);
    out.push(current);
    current = null;
    details = [];
  };

  for (const row of rows) {
    const header = headerCols(row);
    if (header) {
      cols = header;
      continue;
    }
    if (!cols) continue;

    const dateISO = toISO(row[cols.data] ?? "");
    if (dateISO) {
      flush();
      // The single amount cell decides debit vs credit by which learned
      // column it is closest to (exact in practice; nearest as a safety net).
      let amountIdx = -1;
      for (let i = cols.data + 1; i < row.length; i++) {
        if (AMOUNT.test(row[i])) amountIdx = i;
      }
      if (amountIdx === -1) continue;
      const isCredit = Math.abs(amountIdx - cols.credit) < Math.abs(amountIdx - cols.debit);
      current = {
        occurred_on: dateISO,
        type: isCredit ? "income" : "expense",
        amount: toAmount(row[amountIdx]),
        description: (row[cols.detail] ?? "").trim(),
      };
    } else if (
      current &&
      row[cols.detail] &&
      row.slice(0, cols.detail).every((c) => c === "")
    ) {
      details.push(row[cols.detail]);
    }
    // Anything else (account header blocks, signatures, Sold rows) is chrome.
  }
  flush();
  return out;
}

export const ingCsv: Importer = {
  id: "ing-csv",
  label: "ING Bank — extras de cont (CSV)",
  fileKinds: ["csv"],
  detect(file: ImporterFile): boolean {
    if (file.kind !== "csv") return false;
    return file.text.includes("ING Bank") && file.text.includes("Detalii tranzactie");
  },
  parse(file: ImporterFile): ParsedTransaction[] {
    if (file.kind !== "csv") return [];
    const text = file.text.charCodeAt(0) === 0xfeff ? file.text.slice(1) : file.text;
    return parseRows(parseCsv(text));
  },
  accountHint(file: ImporterFile) {
    return statementAccountHint(file, "ing");
  },
};
