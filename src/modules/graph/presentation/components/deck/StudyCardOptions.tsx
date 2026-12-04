import { useState, type ReactNode } from "react";
import { EllipsisIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { StudyCard } from "../../../application/ports/study.port";
import { saveStudyCardCorrection, type StudyCorrectionText } from "../../../infra/study-card-correction";
import { deleteStudiedCard, removeStudiedDeckCard } from "../../../infra/study-card-options";

type Option = "edit" | "delete" | "remove";

export function StudyCardOptions({ card, deckId, onEdited, onRemoved, children }: {
  card: StudyCard;
  deckId?: string;
  onEdited: (next: StudyCorrectionText) => void;
  onRemoved: (deleted: boolean) => void;
  children: (menu: ReactNode) => ReactNode;
}) {
  const [mode, setMode] = useState<Option | null>(null);
  const [draft, setDraft] = useState<StudyCorrectionText>(card);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const graphCard = typeof card.correctionTarget === "object";

  function select(option: Option): void {
    setDraft({ pergunta: card.pergunta, resposta: card.resposta });
    setError("");
    setMode(option);
  }

  async function apply(): Promise<void> {
    setBusy(true);
    setError("");
    try {
      if (mode === "edit") {
        const next = { pergunta: draft.pergunta.trim(), resposta: draft.resposta.trim() };
        await saveStudyCardCorrection(card, next);
        onEdited(next);
      } else if (mode === "delete") {
        await deleteStudiedCard(card);
        onRemoved(true);
      } else if (mode === "remove" && deckId) {
        await removeStudiedDeckCard(deckId, card);
        onRemoved(false);
      }
      setMode(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar o cartão.");
    } finally {
      setBusy(false);
    }
  }

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label="Opções do cartão" disabled={busy} />}>
        <EllipsisIcon className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => select("edit")}>Editar cartão</DropdownMenuItem>
        {deckId && <DropdownMenuItem onClick={() => select("remove")}>Remover do baralho</DropdownMenuItem>}
        {graphCard
          ? <DropdownMenuItem disabled>Exclusão indisponível para cartões do grafo local</DropdownMenuItem>
          : <DropdownMenuItem onClick={() => select("delete")}>Excluir cartão</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <>
      {children(menu)}
      {mode && (
        <section aria-label="Alterar cartão" className="space-y-3 rounded-lg border p-3">
          {mode === "edit" ? (
            <>
              <label className="block text-sm">Pergunta
                <Textarea value={draft.pergunta} disabled={busy} onChange={(event) => setDraft({ ...draft, pergunta: event.target.value })} />
              </label>
              <label className="block text-sm">Resposta
                <Textarea value={draft.resposta} disabled={busy} onChange={(event) => setDraft({ ...draft, resposta: event.target.value })} />
              </label>
            </>
          ) : <p className="text-sm">{mode === "delete"
            ? "Excluir este cartão permanentemente? Ele deixará de aparecer em todos os seus baralhos."
            : "Remover este cartão do baralho? Ele continuará disponível em Flashcards."}</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={mode === "delete" ? "destructive" : "default"}
              disabled={busy || (mode === "edit" && (!draft.pergunta.trim() || !draft.resposta.trim()))}
              onClick={() => void apply()}>
              {busy ? "Salvando…" : { edit: "Salvar edição", delete: "Excluir cartão", remove: "Remover do baralho" }[mode]}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode(null)}>Cancelar</Button>
          </div>
        </section>
      )}
    </>
  );
}
