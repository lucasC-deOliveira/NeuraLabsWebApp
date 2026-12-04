export interface ExamQuestionSource {
  id: string;
  enunciado: string;
  numero?: number;
  alternativas?: readonly { texto: string }[] | null;
}

function searchableExamText(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function uniqueSourcePage(matches: number[]): number | undefined {
  return matches.length === 1 ? matches[0] + 1 : undefined;
}

function explicitQuestionPages(pages: string[]): Map<number, number[]> {
  const markers = new Map<number, number[]>();
  pages.forEach((page, index) => {
    const headings = searchableExamText(page).matchAll(/\bq\s*u\s*e\s*s\s*t\s*a\s*o\s*0*(\d+)\b/g);
    const numbers = new Set([...headings].map((heading) => Number(heading[1])));
    for (const number of numbers) {
      const locations = markers.get(number) ?? [];
      locations.push(index);
      markers.set(number, locations);
    }
  });
  return markers;
}

interface SearchablePage {
  spaced: string;
  compact: string;
}

function phraseMatches(pages: SearchablePage[], text: string): number[] {
  const stem = searchableExamText(text).split(" ").slice(0, 14).join(" ");
  if (stem.length < 18) return [];
  const compact = stem.replaceAll(" ", "");
  return pages.flatMap((page, index) => page.spaced.includes(` ${stem} `) ||
    (compact.length >= 25 && page.compact.includes(compact)) ? [index] : []);
}

function corroboratedPage(pages: SearchablePage[], question: ExamQuestionSource): number | undefined {
  const distinct = new Set(question.alternativas?.map(({ texto }) => searchableExamText(texto)));
  const choices = [...distinct].map((choice) => phraseMatches(pages, choice));
  const candidates = pages.flatMap((_, index) => choices.filter((matches) => matches.includes(index)).length >= 2 ? [index] : []);
  return uniqueSourcePage(candidates);
}

/** Searches physical PDF pages for a unique question stem, e.g. locateExamQuestionPages(pages, questions). */
export function locateExamQuestionPages(pages: string[], questions: ExamQuestionSource[]): Record<string, number> {
  const searchable = pages.map((page) => {
    const normalized = searchableExamText(page);
    return { spaced: ` ${normalized} `, compact: normalized.replaceAll(" ", "") };
  });
  const markers = explicitQuestionPages(pages);
  const locations: Record<string, number> = Object.create(null);
  for (const question of questions) {
    const matches = phraseMatches(searchable, question.enunciado);
    const markerPage = uniqueSourcePage(markers.get(question.numero ?? -1) ?? []);
    const plausible = markerPage && (matches.length === 0 || matches.includes(markerPage - 1)) ? markerPage : undefined;
    const page = plausible ?? uniqueSourcePage(matches) ?? corroboratedPage(searchable, question);
    if (page) locations[question.id] = page;
  }
  return locations;
}
