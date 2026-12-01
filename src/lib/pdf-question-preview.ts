import type { PDFPageProxy } from "pdfjs-dist";
import { questionBand, type PdfQuestionBand, type PdfQuestionHeading } from "./pdf-question-band";
import { locateExamQuestionPages } from "./exam-source-pages";
import type { LocalPdf } from "./pdf-reader";

interface PdfQuestion {
  numero: number;
  enunciado: string;
}

export interface PdfQuestionPreview {
  page: number | null;
  band: PdfQuestionBand | null;
}

interface PositionedText {
  text: string;
  x: number;
  y: number;
  height: number;
}

async function positionedText(page: PDFPageProxy): Promise<PositionedText[]> {
  const viewport = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  return items.flatMap((item) => {
    if (!("str" in item) || !item.str.trim()) return [];
    const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
    return [{ text: item.str, x, y, height: item.height }];
  });
}

function pdfTextRows(items: PositionedText[]): PositionedText[][] {
  const rows: PositionedText[][] = [];
  for (const item of [...items].sort((a, b) => a.y - b.y)) {
    const last = rows.at(-1);
    if (last && Math.abs(last[0].y - item.y) <= 2) last.push(item);
    else rows.push([item]);
  }
  return rows;
}

function extractHeadings(items: PositionedText[]): PdfQuestionHeading[] {
  return pdfTextRows(items).flatMap((row) => {
    const sorted = row.sort((a, b) => a.x - b.x);
    const text = sorted.map((item) => item.text).join(" ").normalize("NFKD").replace(/\p{M}/gu, "");
    const matches = [...text.matchAll(/\bquest\s*ao\s*(\d+)/gi)];
    if (matches.length > 1) return matches.map((match) => ({
      number: Number(match[1]), left: Number.NEGATIVE_INFINITY, baseline: row[0].y, height: row[0].height,
    }));
    const match = matches[0];
    if (!match || match.index !== 0) return [];
    return [{ number: Number(match[1]), left: row[0].x, baseline: row[0].y, height: row[0].height }];
  });
}

/** Locates a question in the original PDF and crops only between clear boundaries, e.g. previewPdfQuestion(book, pages, question). */
export async function previewPdfQuestion(book: LocalPdf, texts: string[], question: PdfQuestion): Promise<PdfQuestionPreview> {
  const page = locateExamQuestionPages(texts, [{ id: "selected", ...question }]).selected ?? null;
  if (!page) return { page, band: null };
  const pdfPage = await book.getPage(page);
  if (pdfPage.rotate % 360 !== 0) return { page, band: null };
  const band = await positionedText(pdfPage).then((items) => questionBand(extractHeadings(items), question.numero)).catch(() => null);
  return { page, band };
}

/** Renders the source PDF's actual pixels, e.g. drawPdfQuestionBand(page, band, canvas, signal). */
export async function drawPdfQuestionBand(page: PDFPageProxy, band: PdfQuestionBand, canvas: HTMLCanvasElement, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  const scale = Math.min(2, 1800 / page.getViewport({ scale: 1 }).width);
  const viewport = page.getViewport({ scale });
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Expected a canvas context for the PDF question crop.");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil((band.bottom - band.top) * scale);
  const drawing = page.render({ canvasContext: context, viewport, transform: [1, 0, 0, 1, 0, -band.top * scale] });
  const cancel = (): void => drawing.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await drawing.promise;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
