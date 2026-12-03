import type { BookGraphIndex } from "@contracts/book-graph-source";
import type { GraphEdgeType, GraphNodeType } from "../types/graph.types";

export interface BookGraphChapter {
  id: string;
  label: string;
  selection: string;
}

const CHAPTER_TITLE = /^(?:(?:cap[íi]tulo|chapter)\s+(\d{1,3})\b|(\d{1,3})[.)]\s+\S)/iu;
const MEMBERSHIP = new Set(["PERTENCE_A", "SUBTOPICO_DE", "HERDA", "TESTA"]);

function chapterMembers(edges: readonly GraphEdgeType[]): Map<string, string[]> {
  const members = new Map<string, string[]>();
  for (const { source, target, type } of edges) {
    if (!MEMBERSHIP.has(type)) continue;
    const sources = members.get(target) ?? [];
    sources.push(source);
    members.set(target, sources);
  }
  return members;
}

function sectionPages(id: string, members: Map<string, string[]>, pages: BookGraphIndex["nodes"]): Set<number> {
  const selected = new Set<number>();
  const visited = new Set<string>();
  const pending = [id];
  while (pending.length) {
    const member = pending.pop()!;
    if (visited.has(member)) continue;
    visited.add(member);
    for (const page of pages[member] ?? []) selected.add(page);
    for (const child of members.get(member) ?? []) pending.push(child);
  }
  return selected;
}

function selectionRanges(pages: number[]): string {
  const ranges: [number, number][] = [];
  for (const page of pages) {
    const previous = ranges.at(-1);
    if (previous && previous[1] + 1 === page) previous[1] = page;
    else ranges.push([page, page]);
  }
  return ranges.map(([start, end]) => start === end ? String(start) : `${start}-${end}`).join(", ");
}

/** Finds numbered chapter topics and their analyzed pages, e.g. bookGraphChapters(index, nodes, edges). */
export function bookGraphChapters(index: BookGraphIndex, nodes: readonly GraphNodeType[], edges: readonly GraphEdgeType[]): BookGraphChapter[] {
  const members = chapterMembers(edges);
  const coverage = [...new Set(index.coverage)].sort((a, b) => a - b);
  return nodes.flatMap(({ id, label, type }) => {
    const match = type === "TOPICO" && CHAPTER_TITLE.exec(label.trim());
    if (!match) return [];
    const pages = sectionPages(id, members, index.nodes);
    const selection = selectionRanges(coverage.filter((page) => pages.has(page)));
    return selection ? [{ id, label, selection, order: Number(match[1] ?? match[2]) }] : [];
  }).sort((a, b) => a.order - b.order).map(({ id, label, selection }) => ({ id, label, selection }));
}
