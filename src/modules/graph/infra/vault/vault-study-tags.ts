import type { VaultNode } from "@/lib/vault-format";
import type { StudyConceptTag } from "../../application/ports/study.port";

interface StudyLink {
  node: VaultNode;
  relation: string;
}

type StudyNeighbors = Map<string, StudyLink[]>;

function addStudyLink(index: StudyNeighbors, id: string, node: VaultNode, relation: string): void {
  const links = index.get(id) ?? [];
  links.push({ node, relation });
  index.set(id, links);
}

function indexStudyNeighbors(nodes: ReadonlyMap<string, VaultNode>): StudyNeighbors {
  const index: StudyNeighbors = new Map();
  for (const node of nodes.values()) {
    for (const edge of node.relacoes) {
      const other = nodes.get(edge.alvo);
      if (!other) continue;
      addStudyLink(index, node.id, other, edge.rel);
      addStudyLink(index, other.id, node, edge.rel);
    }
  }
  return index;
}

function studyParents(index: StudyNeighbors, id: string, type: VaultNode["tipo"]): VaultNode[] {
  return (index.get(id) ?? [])
    .filter(({ node, relation }) => node.tipo === type && relation === "PERTENCE_A")
    .map(({ node }) => node);
}

function studyTopicTags(index: StudyNeighbors, concept: VaultNode, topic?: VaultNode): StudyConceptTag[] {
  const name = concept.nome ?? concept.titulo ?? "";
  const subjects = topic ? studyParents(index, topic.id, "ASSUNTO") : [];
  return (subjects.length ? subjects : [undefined]).map((subject) => ({
    conceito: name, topico: topic?.nome ?? topic?.titulo ?? "", topicoId: topic?.id ?? "",
    assunto: subject?.nome ?? subject?.titulo ?? "", assuntoId: subject?.id ?? "",
  }));
}

/** Indexes a loaded vault graph once to find a study card's tags by ID.
 * @example const tags = makeVaultStudyTags(nodes)("card-id")
 */
export function makeVaultStudyTags(nodes: ReadonlyMap<string, VaultNode>): (id: string) => StudyConceptTag[] {
  const index = indexStudyNeighbors(nodes);
  return (id): StudyConceptTag[] => (index.get(id) ?? [])
    .filter(({ node }) => node.tipo === "CONCEITO")
    .flatMap(({ node }) => {
      const topics = studyParents(index, node.id, "TOPICO");
      return (topics.length ? topics : [undefined]).flatMap((topic) => studyTopicTags(index, node, topic));
    });
}
