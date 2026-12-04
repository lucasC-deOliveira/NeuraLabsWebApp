import { desktop } from "@/lib/vault-bridge";
import { HttpFlashcardsAdapter } from "@/modules/flashcards/infra/http/flashcards-http.adapter";
import { HttpBaralhosAdapter } from "@/modules/baralhos/infra/http/baralhos-http.adapter";
import { configuredStudyVault } from "@/modules/study/infra/electron-vault-study";
import { catalogVaultCards, transformVaultCards } from "@/modules/study/infra/vault-card-catalog";
import type { StudyCard } from "../application/ports/study.port";
import { makeVaultGraphEdges } from "./vault/graph-vault-edges";

/** Removes a card entity from its study storage, e.g. deleteStudiedCard(card). */
export async function deleteStudiedCard(card: StudyCard): Promise<void> {
  if (!card.correctionTarget) return new HttpFlashcardsAdapter().deleteFlashcard(card.id);
  if (card.correctionTarget !== "vault") throw new Error("Gerencie este cartão no grafo do vault.");
  const store = await requireStudyVault();
  await store.update((library) => transformVaultCards(library, (entry) => entry.id === card.id ? null : entry));
}

/** Removes deck membership, e.g. removeStudiedDeckCard(deckId, card). */
export async function removeStudiedDeckCard(deckId: string, card: StudyCard): Promise<void> {
  const target = card.correctionTarget;
  if (!target) return new HttpBaralhosAdapter().removeCard(deckId, card.id);
  if (target === "vault") return removeCatalogMembership(deckId, card.id);
  const edge = JSON.stringify([deckId, card.id, "CONTEM"]);
  await makeVaultGraphEdges(desktop.vault).deleteEdge(edge, target.graphId);
}

async function requireStudyVault(): Promise<NonNullable<Awaited<ReturnType<typeof configuredStudyVault>>>> {
  const store = await configuredStudyVault();
  if (!store) throw new Error("O vault não está disponível.");
  return store;
}

async function removeCatalogMembership(deckId: string, cardId: string): Promise<void> {
  const store = await requireStudyVault();
  await store.update((library) => {
    if (!library.decks.some((deck) => deck.id === deckId)) throw new Error("O baralho não está mais no vault.");
    return {
      ...library,
      cards: catalogVaultCards(library),
      decks: library.decks.map((deck) => deck.id === deckId
        ? { ...deck, cards: deck.cards.filter((entry) => entry.id !== cardId) }
        : deck),
    };
  });
}
