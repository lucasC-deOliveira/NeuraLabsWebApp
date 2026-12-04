import { desktop } from "@/lib/vault-bridge";
import { HttpFlashcardsAdapter } from "@/modules/flashcards/infra/http/flashcards-http.adapter";
import { configuredStudyVault } from "@/modules/study/infra/electron-vault-study";
import { catalogVaultCards, transformVaultCards } from "@/modules/study/infra/vault-card-catalog";
import { makeVaultGraphNodeEditor } from "./vault/graph-vault-nodes";

export interface StudyCorrectionText {
  pergunta: string;
  resposta: string;
}

type CorrectionCard = StudyCorrectionText & { id: string; correctionTarget?: "vault" | { graphId: string } };

const staleMessage = "O cartão mudou desde que a sessão abriu. Reabra o estudo antes de aplicar.";

async function saveGraphCorrection(card: CorrectionCard, next: StudyCorrectionText, graphId: string): Promise<void> {
  const editor = makeVaultGraphNodeEditor(desktop.vault, graphId);
  const current = await editor.getNodeDetails("FLASHCARD", card.id);
  if (current?.pergunta !== card.pergunta || current?.resposta !== card.resposta) throw new Error(staleMessage);
  await editor.updateGraphNode("FLASHCARD", card.id, { ...next }, graphId);
}

async function saveCatalogCorrection(card: CorrectionCard, next: StudyCorrectionText): Promise<void> {
  const store = await configuredStudyVault();
  if (!store) throw new Error("O vault não está disponível.");
  await store.update((library) => {
    const current = catalogVaultCards(library).find((entry) => entry.id === card.id);
    if (current?.question !== card.pergunta || current?.answer !== card.resposta) throw new Error(staleMessage);
    return transformVaultCards(library, (entry) => entry.id === card.id
      ? { ...entry, question: next.pergunta, answer: next.resposta }
      : entry);
  });
}

/** Saves the correction where the study card was loaded.
 * @example await saveStudyCardCorrection(card, suggestion)
 */
export async function saveStudyCardCorrection(card: CorrectionCard, next: StudyCorrectionText): Promise<void> {
  const target = card.correctionTarget;
  if (target === "vault") return saveCatalogCorrection(card, next);
  if (target) return saveGraphCorrection(card, next, target.graphId);
  await new HttpFlashcardsAdapter().updateFlashcard(card.id, next);
}
