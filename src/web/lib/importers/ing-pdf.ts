import type { Importer, ImporterFile, ParsedTransaction, PdfPage } from "./types";
import { statementAccountHint } from "./account-hints";
import { lineText, toLines } from "./pdf-text";

// ING Bank Romania account statement ("Extras de cont", Romanian).
//
// Layout per page: a table "Data | Detalii tranzactie | Debit | Credit".
// Each transaction is a single line with a long Romanian date in the Data
// column ("01 ianuarie 2026"), the title in the Detalii column ("Cumparare
// POS") and the amount right-aligned under Debit or Credit; the following
// label lines ("Terminal:...", "Referinta:...") sit at the Detalii column's x
// until the next dated line. Footer chrome (signatures, page numbers, DGS
// notice) starts at other x positions, so column position alone separates
// details from chrome. The last page has only "Sold iniţial/final" and no
// table header — pages without a header are skipped entirely.

// Romanian number format: 1.234,56
const AMOUNT = /^\d{1,3}(?:\.\d{3})*,\d{2}$/;
// Right-edge alignment tolerance (PDF user-space units).
const COL_TOLERANCE = 10;

const MONTHS: Record<string, string> = {
  ianuarie: "01",
  februarie: "02",
  martie: "03",
  aprilie: "04",
  mai: "05",
  iunie: "06",
  iulie: "07",
  august: "08",
  septembrie: "09",
  octombrie: "10",
  noiembrie: "11",
  decembrie: "12",
};

// toISO/toAmount/cleanDetail are shared with the ING CSV importer — the CSV
// export carries the same dates, amounts and detail labels.
export function toISO(s: string): string | null {
  const m = s.toLowerCase().match(/^(\d{2}) ([a-z]+) (\d{4})$/);
  if (!m) return null;
  const month = MONTHS[m[2]];
  return month ? `${m[3]}-${month}-${m[1]}` : null;
}

export function toAmount(s: string): string {
  return s.replace(/\./g, "").replace(",", ".");
}

// Reference/card/authorization lines identify the transaction to the bank,
// not to the user; account IBANs likewise. The rest (merchant, payer, free
// text) becomes the description, with its label prefix stripped.
const NOISE = /^(Numar card|Data autorizarii|Numar autorizare|Referinta|In contul|Din contul):/i;
const LABEL = /^(Terminal|Platita la|Ordonator|Beneficiar|Detalii):\s*/i;

export function cleanDetail(lines: string[]): string {
  return lines
    .filter((l) => !NOISE.test(l))
    .map((l) => l.replace(LABEL, ""))
    .filter((l) => l && !/^Suma tranzactiei:/i.test(l))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePages(pages: PdfPage[]): ParsedTransaction[] {
  const out: ParsedTransaction[] = [];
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

  for (const page of pages) {
    const lines = toLines(page.items);

    // Column geometry from this page's table header; amounts right-align with
    // the Debit/Credit labels, details left-align with "Detalii tranzactie".
    let debitRight: number | null = null;
    let creditRight: number | null = null;
    let detailX: number | null = null;
    let headerY: number | null = null;
    for (const line of lines) {
      const debit = line.find((i) => i.str === "Debit");
      const credit = line.find((i) => i.str === "Credit");
      const detail = line.find((i) => i.str.startsWith("Detalii"));
      if (debit && credit && detail) {
        debitRight = debit.x + debit.width;
        creditRight = credit.x + credit.width;
        detailX = detail.x;
        headerY = debit.y;
        break;
      }
    }
    if (debitRight === null || creditRight === null || detailX === null || headerY === null) {
      continue; // summary/back page without a transaction table
    }

    for (const line of lines) {
      if (line[0].y >= headerY) continue; // header and everything above it

      const dateISO = toISO(line[0].str);
      if (dateISO && line[0].x < page.width * 0.2) {
        flush();
        const last = line[line.length - 1];
        const lastRight = last.x + last.width;
        const isDebit = AMOUNT.test(last.str) && Math.abs(lastRight - debitRight) < COL_TOLERANCE;
        const isCredit =
          AMOUNT.test(last.str) && Math.abs(lastRight - creditRight) < COL_TOLERANCE;
        if (!isDebit && !isCredit) continue;
        current = {
          occurred_on: dateISO,
          type: isDebit ? "expense" : "income",
          amount: toAmount(last.str),
          description: line
            .slice(1, -1)
            .map((i) => i.str)
            .join(" ")
            .trim(),
        };
      } else if (current && Math.abs(line[0].x - detailX) < COL_TOLERANCE) {
        details.push(lineText(line));
      }
      // Anything else (footer signatures, page numbers, DGS notice) is chrome.
    }
  }
  flush();
  return out;
}

export const ingPdf: Importer = {
  id: "ing-pdf",
  label: "ING Bank — extras de cont (PDF)",
  fileKinds: ["pdf"],
  detect(file: ImporterFile): boolean {
    if (file.kind !== "pdf") return false;
    const text = file.pages
      .slice(0, 2)
      .map((p) => p.items.map((i) => i.str).join(" "))
      .join(" ");
    return text.includes("ING Bank") && text.includes("Extras de cont");
  },
  parse(file: ImporterFile): ParsedTransaction[] {
    if (file.kind !== "pdf") return [];
    return parsePages(file.pages);
  },
  accountHint(file: ImporterFile) {
    return statementAccountHint(file, "ing");
  },
};
