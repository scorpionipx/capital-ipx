import type { Importer, ImporterFile } from "./types";
import { bancaTransilvaniaPdf } from "./banca-transilvania-pdf";
import { ingPdf } from "./ing-pdf";
import { ingCsv } from "./ing-csv";

// One importer per supported export format. Add new banks/apps here.
export const IMPORTERS: Importer[] = [bancaTransilvaniaPdf, ingPdf, ingCsv];

export function detectImporter(file: ImporterFile): Importer | null {
  return IMPORTERS.find((i) => i.fileKinds.includes(file.kind) && i.detect(file)) ?? null;
}
