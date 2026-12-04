import { describe, expect, it } from "vitest";
import type { VaultNode } from "@/lib/vault-format";
import { makeVaultStudyTags } from "./vault-study-tags";

function studyNode(id: string, tipo: VaultNode["tipo"], relacoes: VaultNode["relacoes"] = []): VaultNode {
  return { id, tipo, grafoId: "graph", nome: id, relacoes };
}

describe("makeVaultStudyTags", () => {
  it("reads the concept and its topic and subject from the graph", () => {
    const entries = [
      studyNode("card", "FLASHCARD"),
      studyNode("concept", "CONCEITO", [
        { alvo: "card", rel: "TESTA", peso: 1 },
        { alvo: "topic", rel: "PERTENCE_A", peso: 1 },
      ]),
      studyNode("topic", "TOPICO", [{ alvo: "subject", rel: "PERTENCE_A", peso: 1 }]),
      studyNode("subject", "ASSUNTO"),
    ];
    const tags = makeVaultStudyTags(new Map(entries.map((node) => [node.id, node])));
    expect(tags("card")).toEqual([{
      conceito: "concept", topico: "topic", topicoId: "topic", assunto: "subject", assuntoId: "subject",
    }]);
    expect(tags("unlinked")).toEqual([]);
  });
});
