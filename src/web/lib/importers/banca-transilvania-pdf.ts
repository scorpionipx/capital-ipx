import type { Importer, ImporterFile, ParsedTransaction, PdfPage } from "./types";
import { statementAccountHint } from "./account-hints";
import { lineText, toLines } from "./pdf-text";

// Banca Transilvania account statement ("Extras de cont", Romanian).
//
// Layout per page: a table "Data | Descriere | Debit | Credit". Each
// transaction starts on a line whose right-most token is an amount printed in
// either the Debit or the Credit column (same baseline as the title, e.g.
// "Plata la POS ... 55.00"); the wrapped merchant details follow on their own
// lines until the next amount line. Day summary rows (RULAJ ZI / SOLD FINAL
// ZI) and the SUME BLOCATE section (pending card holds, not booked) are
// skipped. Debit vs Credit is decided by which column's right edge the amount
// aligns with — description text also contains amounts ("valoare tranzactie:
// 55.00 RON") but those never align with the columns.

const AMOUNT = /^\d{1,3}(?:,\d{3})*\.\d{2}$/;
const DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
// Right-edge alignment tolerance (PDF user-space units).
const COL_TOLERANCE = 10;

const SUMMARY = /RULAJ ZI|SOLD FINAL|SOLD ANTERIOR/;
const STOP = /RULAJ TOTAL CONT|SUME BLOCATE/;
// Per-page chrome repeated outside the table body.
const CHROME =
  /BANCA TRANSILVANIA S\.A\.|www\.bancatransilvania\.ro|Info clienti|Solicitant:|Tiparit:|apelabil din orice retea/;

function toISO(d: string): string | null {
  const m = d.match(DATE);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function cleanDetail(detail: string): string {
  return detail
    .replace(/valoare tranzactie: [\d.,]+ RON/gi, "")
    .replace(/comision tranzactie [\d.,]+ RON;?/gi, "")
    .replace(/RRN:? ?\d+;?/gi, "")
    .replace(/TID:? ?\S+/gi, "")
    .replace(/REF: ?\S+/g, "")
    .replace(/;\s*[A-ZĂÂÎȘȚ-]{2,} [A-ZĂÂÎȘȚ -]{2,};/g, " ") // "; BURLACU THEODOR-ANDREI;"
    .replace(/\s+/g, " ")
    .trim();
}

function parsePages(pages: PdfPage[]): ParsedTransaction[] {
  const out: ParsedTransaction[] = [];
  let currentDate: string | null = null;
  let current: ParsedTransaction | null = null;
  let details: string[] = [];

  const flush = () => {
    if (!current) return;
    const detail = cleanDetail(details.join(" "));
    current.description = [current.description, detail]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 300);
    out.push(current);
    current = null;
    details = [];
  };

  for (const page of pages) {
    const lines = toLines(page.items);

    // Column geometry from this page's "Data Descriere Debit Credit" header;
    // amounts are right-aligned with the header labels.
    let debitRight: number | null = null;
    let creditRight: number | null = null;
    let headerY: number | null = null;
    for (const line of lines) {
      const debit = line.find((i) => i.str === "Debit");
      const credit = line.find((i) => i.str === "Credit");
      if (debit && credit) {
        debitRight = debit.x + debit.width;
        creditRight = credit.x + credit.width;
        headerY = debit.y;
        break;
      }
    }
    if (debitRight === null || creditRight === null || headerY === null) continue;

    for (const line of lines) {
      if (line[0].y >= headerY) continue; // header and everything above it
      const text = lineText(line);
      if (STOP.test(text)) {
        flush();
        // A single PDF can concatenate one monthly statement after another.
        // Stop this page's table, then let the next page discover a new header.
        break;
      }
      if (CHROME.test(text) || /^\d+ \/ \d+$/.test(text)) continue;
      if (SUMMARY.test(text)) {
        flush();
        continue;
      }

      let items = line;
      const dateISO = toISO(items[0].str);
      // A date in the leftmost (Data) column opens a new day group.
      if (dateISO && items[0].x < page.width * 0.2) {
        currentDate = dateISO;
        items = items.slice(1);
        if (items.length === 0) continue;
      }

      const last = items[items.length - 1];
      const lastRight = last.x + last.width;
      const isDebit = AMOUNT.test(last.str) && Math.abs(lastRight - debitRight) < COL_TOLERANCE;
      const isCredit = AMOUNT.test(last.str) && Math.abs(lastRight - creditRight) < COL_TOLERANCE;

      if ((isDebit || isCredit) && currentDate) {
        flush();
        current = {
          occurred_on: currentDate,
          type: isDebit ? "expense" : "income",
          amount: last.str.replace(/,/g, ""),
          description: items
            .slice(0, -1)
            .map((i) => i.str)
            .join(" ")
            .trim(),
        };
      } else if (current) {
        details.push(text);
      }
    }
  }
  flush();
  return out;
}

export const bancaTransilvaniaPdf: Importer = {
  id: "bt-pdf",
  label: "Banca Transilvania — extras de cont (PDF)",
  fileKinds: ["pdf"],
  detect(file: ImporterFile): boolean {
    if (file.kind !== "pdf") return false;
    const text = file.pages
      .slice(0, 2)
      .map((p) => p.items.map((i) => i.str).join(" "))
      .join(" ");
    return text.includes("BANCA TRANSILVANIA") && text.includes("EXTRAS CONT");
  },
  parse(file: ImporterFile): ParsedTransaction[] {
    if (file.kind !== "pdf") return [];
    return parsePages(file.pages);
  },
  accountHint(file: ImporterFile) {
    return statementAccountHint(file, "bt");
  },
};
