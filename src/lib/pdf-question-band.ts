export interface PdfQuestionHeading {
  number: number;
  left: number;
  baseline: number;
  height: number;
}

export interface PdfQuestionBand {
  top: number;
  bottom: number;
}

/** Finds an isolated vertical question region, e.g. questionBand(headings, 17). */
export function questionBand(headings: PdfQuestionHeading[], number: number): PdfQuestionBand | null {
  const ordered = [...headings].sort((a, b) => a.baseline - b.baseline);
  const index = ordered.findIndex((heading) => heading.number === number);
  const start = ordered[index];
  const next = ordered[index + 1];
  if (!start || !next || next.number !== number + 1) return null;
  if (headings.filter((heading) => heading.number === number).length !== 1) return null;
  if (ordered.some((heading) => !Number.isFinite(heading.left) || Math.abs(heading.left - start.left) > 24)) return null;
  const top = Math.max(0, start.baseline - start.height - 3);
  const bottom = next.baseline - next.height - 3;
  return bottom - top >= 32 ? { top, bottom } : null;
}
