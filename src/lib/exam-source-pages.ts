interface ExamQuestionSource {
  id: string;
  enunciado: string;
  numero: number;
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
    const numbers = new Set(page.split(/\r?\n/).flatMap((line) => {
      const heading = /^questao\s+0*(\d+)\b/.exec(searchableExamText(line));
      return heading ? [Number(heading[1])] : [];
    }));
    for (const number of numbers) {
      const locations = markers.get(number) ?? [];
      locations.push(index);
      markers.set(number, locations);
    }
  });
  return markers;
}

/** Searches physical PDF pages for a unique question stem, e.g. locateExamQuestionPages(pages, questions). */
export function locateExamQuestionPages(pages: string[], questions: ExamQuestionSource[]): Record<string, number> {
  const searchable = pages.map((page) => ` ${searchableExamText(page)} `);
  const markers = explicitQuestionPages(pages);
  const locations: Record<string, number> = Object.create(null);
  for (const { id, enunciado, numero } of questions) {
    const stem = searchableExamText(enunciado).split(" ").slice(0, 14).join(" ");
    const matches = stem.length < 18 ? [] : searchable.flatMap((page, index) => page.includes(` ${stem} `) ? [index] : []);
    const markerPage = uniqueSourcePage(markers.get(numero) ?? []);
    const page = uniqueSourcePage(matches) ?? markerPage;
    if (page && (matches.length === 0 || matches.includes(page - 1))) locations[id] = page;
  }
  return locations;
}
