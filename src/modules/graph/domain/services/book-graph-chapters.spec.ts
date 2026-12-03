import { expect, it } from "vitest";
import type { GraphEdgeType, GraphNodeType } from "../types/graph.types";
import { bookGraphChapters } from "./book-graph-chapters";

const node = (id: string, label: string, type = "TOPICO"): GraphNodeType =>
  ({ id, label, type, nivelDominio: 0, prioridadeRevisao: 5 });
const edge = (source: string, target: string, type: string): GraphEdgeType => ({ source, target, type, peso: 1 });

it("lists numbered chapters with nested analyzed pages, without filling in gaps", () => {
  const nodes = [node("two", "02. Agentes"), node("one", "01. Introdução"), node("section", "Seção"), node("empty", "03. Busca")];
  const edges = [
    edge("section", "one", "SUBTOPICO_DE"),
    edge("concept", "section", "PERTENCE_A"),
    edge("card", "concept", "HERDA"),
    edge("two", "one", "DEPENDE_DE"),
  ];
  const index = { coverage: [9, 5, 7, 6, 3], imported: [], edges: {},
    nodes: { two: [9], section: [3], concept: [5, 6, 8], card: [7] } };
  expect(bookGraphChapters(index, nodes, edges)).toEqual([
    { id: "one", label: "01. Introdução", selection: "3, 5-7" },
    { id: "two", label: "02. Agentes", selection: "9" },
  ]);
});
