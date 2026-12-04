import { renderExamMathText } from './pdf-math-page-text';

/** Reads trailing PDF pages for import debugging, e.g. readLastExamPdfPages(pdfBuffer, 3). */
export async function readLastExamPdfPages(buffer: Buffer, count: number): Promise<string> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loading = getDocument({ data: new Uint8Array(buffer) });
  try {
    const document = await loading.promise;
    const pages: string[] = [];
    for (
      let number = Math.max(1, document.numPages - count + 1);
      number <= document.numPages;
      number++
    ) {
      const page = await document.getPage(number);
      const { items } = await page.getTextContent();
      pages.push(renderExamMathText(items.filter((item) => 'str' in item)));
    }
    return pages.join('\n\n');
  } finally {
    await loading.destroy();
  }
}
