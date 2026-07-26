// Statement import: each bank export format gets its own Importer that turns
// a file into ParsedTransactions the review screen can show. Amounts stay
// decimal strings until import time — minor-unit conversion needs the target
// account's decimal_places.

export type PdfTextItem = { str: string; x: number; y: number; width: number };
export type PdfPage = { width: number; items: PdfTextItem[] };

export type ImporterFile =
  | { kind: "pdf"; pages: PdfPage[] }
  | { kind: "csv"; text: string };

export type ParsedTransaction = {
  occurred_on: string; // YYYY-MM-DD
  type: "income" | "expense";
  amount: string; // major units, no grouping, e.g. "2600.00"
  description: string; // cleaned merchant/detail text
};

export type StatementAccountHint = {
  institutionId: string;
  institutionName: string;
  suggestedName: string;
  currencyCode: string;
  accountRef: string | null;
};

export interface Importer {
  id: string;
  label: string;
  fileKinds: ("pdf" | "csv")[];
  detect(file: ImporterFile): boolean;
  parse(file: ImporterFile): ParsedTransaction[];
  accountHint?(file: ImporterFile): StatementAccountHint;
}
