import { useState, type ReactNode } from "react";
import { SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MarkdownContent } from "@/components/markdown-content";
import { graphHttp } from "../../../infra/http";
import { saveStudyCardCorrection, type StudyCorrectionText } from "../../../infra/study-card-correction";
import type { StudyCard } from "../../../application/ports/study.port";

export function StudyCardCorrection({ card, onApplied, children }: {
  card: StudyCard;
  onApplied: (next: StudyCorrectionText) => void;
  children: (action: ReactNode) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState<StudyCorrectionText | null>(null);
  const [busy, setBusy] = useState<"generating" | "saving" | null>(null);
  const [error, setError] = useState("");
  const [original, setOriginal] = useState(false);
  const shown = original ? card : draft;

  async function generate(): Promise<void> {
    if (!note.trim()) return;
    setBusy("generating");
    setError("");
    try {
      const next = await graphHttp.improveFlashcard({
        pergunta: card.pergunta, resposta: card.resposta, operations: ["content"], correctionNote: note.trim(),
      });
      if (next.pergunta === card.pergunta && next.resposta === card.resposta) {
        setError("A IA não sugeriu mudanças. Você pode detalhar o erro e tentar novamente.");
        return;
      }
      setOriginal(false);
      setDraft(next);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível gerar a correção.");
    } finally {
      setBusy(null);
    }
  }

  async function apply(): Promise<void> {
    if (!draft) return;
    setBusy("saving");
    setError("");
    try {
      await saveStudyCardCorrection(card, draft);
      onApplied(draft);
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a correção.");
    } finally {
      setBusy(null);
    }
  }

  function close(): void {
    setOpen(false);
    setNote("");
    setDraft(null);
    setError("");
  }

  const action = (
    <Button size="sm" variant="ghost" aria-expanded={open} disabled={open} onClick={() => setOpen(true)}>
      <SparklesIcon className="size-4" /> Corrigir com IA
    </Button>
  );

  return (
    <>
    {children(action)}
    {open && <section aria-label="Corrigir flashcard com IA" className="space-y-3 rounded-lg border p-3">
      {shown ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">{original ? "Versão original" : "Sugestão da IA"}</p>
            <Button size="sm" variant="ghost" onClick={() => setOriginal(!original)}>
              {original ? "Ver sugestão" : "Comparar com original"}
            </Button>
          </div>
          <MarkdownContent>{shown.pergunta}</MarkdownContent>
          <MarkdownContent>{shown.resposta}</MarkdownContent>
        </>
      ) : (
        <Textarea aria-label="Qual erro você identificou?" placeholder="Descreva o erro que você identificou…" value={note}
          maxLength={1000} disabled={!!busy} onChange={(event) => setNote(event.target.value)} />
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {draft ? (
          <Button size="sm" disabled={!!busy} onClick={() => void apply()}>{busy === "saving" ? "Salvando…" : "Aplicar correção"}</Button>
        ) : (
          <Button size="sm" disabled={!!busy || !note.trim()} onClick={() => void generate()}>
            {busy === "generating" ? "Analisando o erro…" : "Gerar sugestão"}
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={close}>Cancelar</Button>
      </div>
    </section>}
    </>
  );
}
