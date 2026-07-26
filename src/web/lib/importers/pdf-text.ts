import type { PdfPage, PdfTextItem } from "./types";

// pdf.js's getTextContent() does `for await (... of readableStream)`, but
// ReadableStream async iteration only exists in Safari/WebKit 18.4+ (all iOS
// browsers are WebKit). Its bundled core-js polyfills don't cover it, so
// without this, parsing dies with "undefined is not a function (near 'of')".
function polyfillStreamAsyncIterator() {
  const proto = ReadableStream.prototype as ReadableStream & {
    [Symbol.asyncIterator]?: () => AsyncIterator<unknown>;
  };
  if (proto[Symbol.asyncIterator]) return;
  proto[Symbol.asyncIterator] = async function* (this: ReadableStream) {
    const reader = this.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        yield value;
      }
    } finally {
      reader.releaseLock();
    }
  };
}

// Extract positioned text from a PDF in the browser. pdf.js is heavy, so it is
// loaded on demand the first time a PDF is parsed, never in the main bundle.
// The legacy build is used because the modern one needs current-year browser
// APIs at runtime (Vite only transpiles syntax, it does not polyfill), which
// broke imports on older Safari/Chrome.
export async function extractPdfPages(data: ArrayBuffer): Promise<PdfPage[]> {
  polyfillStreamAsyncIterator();
  const pdfjs: typeof import("pdfjs-dist") = await import(
    "pdfjs-dist/legacy/build/pdf.mjs"
  );
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();

  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    const pages: PdfPage[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const items: PdfTextItem[] = [];
      for (const item of content.items) {
        if (!("str" in item)) continue; // TextMarkedContent
        const str = item.str.trim();
        if (!str) continue;
        // transform = [scaleX, skewX, skewY, scaleY, x, y] in PDF user space
        // (y grows upward — callers sort descending y for top-to-bottom order).
        items.push({ str, x: item.transform[4], y: item.transform[5], width: item.width });
      }
      pages.push({ width: page.view[2], items });
    }
    return pages;
  } finally {
    void doc.destroy();
  }
}

// Cluster positioned items into visual lines (same baseline ± tolerance),
// top-to-bottom, items left-to-right.
export function toLines(items: PdfTextItem[], tolerance = 3): PdfTextItem[][] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PdfTextItem[][] = [];
  let currentY = Infinity;
  for (const item of sorted) {
    if (Math.abs(item.y - currentY) > tolerance) {
      lines.push([]);
      currentY = item.y;
    }
    lines[lines.length - 1].push(item);
  }
  for (const line of lines) line.sort((a, b) => a.x - b.x);
  return lines;
}

export function lineText(line: PdfTextItem[]): string {
  return line.map((i) => i.str).join(" ");
}
