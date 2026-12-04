export interface PdfExamTextItem {
  str: string;
  width: number;
  transform: number[];
}

interface PdfExamPage {
  getTextContent(options: {
    normalizeWhitespace: boolean;
    disableCombineTextItems: boolean;
  }): Promise<{ items: PdfExamTextItem[] }>;
}

const BASE = /(?<![\p{L}\p{N}])\d+(?:[.,]\d+)?$/u;
const EXPONENT = /^[−+-]?\d{1,6}$/u;
const UNICODE_POWER = /(?<![\p{L}\p{N}])(\d+(?:[.,]\d+)?)([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,6})/gu;

function latexPower(base: string, exponent: string): string {
  return `$${base.replace(',', '{,}')}^{${exponent.normalize('NFKC').replace(/[−⁻]/gu, '-')}}$`;
}

function isRaisedDigit(base: PdfExamTextItem, item: PdfExamTextItem): boolean {
  const size = Math.abs(base.transform[3]);
  const rise = item.transform[5] - base.transform[5];
  const gap = item.transform[4] - base.transform[4] - base.width;
  return (
    EXPONENT.test(item.str) &&
    size > 0 &&
    Math.abs(item.transform[3]) <= size * 0.85 &&
    rise >= size * 0.23 &&
    rise <= size * 0.9 &&
    gap >= -size * 0.22 &&
    gap <= size * 0.3
  );
}

function continuesRaisedDigits(
  previous: PdfExamTextItem,
  next: PdfExamTextItem,
  y: number,
): boolean {
  const gap = next.transform[4] - previous.transform[4] - previous.width;
  return /^\d+$/u.test(next.str) && gap >= -1 && gap <= 2 && Math.abs(next.transform[5] - y) <= 0.5;
}

function readPower(items: PdfExamTextItem[], index: number): { text: string; last: number } {
  const item = items[index];
  const base = BASE.exec(item.str);
  const raised = items[index + 1];
  if (!base || !raised || !isRaisedDigit(item, raised)) return { text: item.str, last: index };
  let last = index + 1;
  let exponent = raised.str;
  while (items[last + 1] && exponent.length < 6) {
    const next = items[last + 1];
    if (
      exponent.length + next.str.length > 6 ||
      !continuesRaisedDigits(items[last], next, raised.transform[5])
    )
      break;
    exponent += next.str;
    last += 1;
  }
  return { text: item.str.slice(0, base.index) + latexPower(base[0], exponent), last };
}

/** Restores explicit and geometrically raised numeric exponents, e.g. 10⁰⁵ becomes $10^{05}$. */
export function renderExamMathText(items: PdfExamTextItem[]): string {
  let previous: PdfExamTextItem | undefined;
  let text = '';
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (!item.str) continue;
    if (previous) text += runSeparator(previous, item);
    const power = readPower(items, index);
    text += power.text.replace(UNICODE_POWER, (_, base: string, exponent: string) =>
      latexPower(base, exponent),
    );
    previous = item;
    index = power.last;
  }
  return text;
}

function runSeparator(previous: PdfExamTextItem, next: PdfExamTextItem): string {
  const yDelta = Math.abs(previous.transform[5] - next.transform[5]);
  const size = Math.abs(previous.transform[3]);
  if (yDelta > Math.max(0.5, size * 0.12)) {
    return yDelta >= size * 0.65 && !/[\s‐‑-]$/u.test(previous.str) ? ' \n' : '\n';
  }
  if (/\s$/u.test(previous.str) || /^(?:\s|[,.;:!?%)\]}])/u.test(next.str)) return '';
  const gap = next.transform[4] - previous.transform[4] - previous.width;
  return gap >= Math.max(1, size * 0.16) ? ' ' : '';
}

/** Adapts the PDF text layer before the exam parser loses glyph geometry. */
export async function renderExamPdfPage(page: PdfExamPage): Promise<string> {
  const { items } = await page.getTextContent({
    normalizeWhitespace: false,
    disableCombineTextItems: false,
  });
  return renderExamMathText(items);
}
