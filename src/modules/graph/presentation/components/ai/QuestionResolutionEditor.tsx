import { useState, type ReactElement } from "react";
import { MarkdownContent } from "@/components/markdown-content";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const shortcutHeading = "### Macetes para resolver rápido";

/** Edits a Markdown walkthrough and lets the user review an AI suggestion before saving. */
export function QuestionResolutionEditor({ text, busy, onGenerate, onSave }: {
  text: string;
  busy: boolean;
  onGenerate: () => Promise<string | null>;
  onSave: (markdown: string) => Promise<void>;
}): ReactElement {
  const [draft, setDraft] = useState(text);
  const [preview, setPreview] = useState(false);
  const generate = async (): Promise<void> => {
    const suggestion = await onGenerate();
    if (suggestion === null) return;
    setDraft(suggestion);
    setPreview(true);
  };
  const addShortcutSection = (): void => {
    setDraft((current) => current.split(/\r?\n/).some((line) => line.trim() === shortcutHeading)
      ? current : `${current.trimEnd() ? `${current.trimEnd()}\n\n` : ""}${shortcutHeading}\n\n`);
    setPreview(false);
  };
  return (
    <section className="space-y-3" aria-label="Como resolver passo a passo">
      <p className="text-sm text-muted-foreground">
        Use uma lista numerada. Em matemática, mostre cada transformação em LaTeX e explique a operação usada.
        Para código, use três crases com a linguagem.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" aria-pressed={!preview} onClick={() => setPreview(false)}>Escrever Markdown</Button>
        <Button size="sm" variant="outline" aria-pressed={preview} onClick={() => setPreview(true)}>Ver prévia</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void generate()}>Gerar passos com IA</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={addShortcutSection}>Adicionar macetes</Button>
      </div>
      {preview ? (
        <div className="min-w-0 rounded-lg border p-3">
          {draft.trim() ? <MarkdownContent>{draft}</MarkdownContent> : <p className="text-sm text-muted-foreground">A resolução está vazia.</p>}
        </div>
      ) : <Textarea aria-label="Resolução em Markdown" rows={8} value={draft}
        disabled={busy} onChange={(event) => setDraft(event.target.value)} />}
      {busy && <p role="status" className="text-sm text-muted-foreground">Processando resolução…</p>}
      <Button size="sm" disabled={busy || draft.trim() === text.trim()} onClick={() => void onSave(draft.trim())}>
        Salvar resolução
      </Button>
    </section>
  );
}
