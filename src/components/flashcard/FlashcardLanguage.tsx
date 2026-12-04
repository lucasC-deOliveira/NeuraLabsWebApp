import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { MarkdownContent } from "@/components/markdown-content";
import { desktop } from "@/lib/vault-bridge";
import { splitFlashcardBibliography } from "./flashcard-bibliography";

interface CardText {
  question: string;
  answer: string;
}

interface SavedTranslation {
  source: CardText;
  english: CardText;
}

function translationPath(id: string): string {
  return `.neuralabs/study/translations/${id}.json`;
}

async function loadTranslation(folder: string, id: string, source: CardText): Promise<CardText | null> {
  const raw = await desktop.vault.readFile(folder, translationPath(id));
  if (!raw) return null;
  const saved = JSON.parse(raw) as Partial<SavedTranslation>;
  if (saved.source?.question !== source.question || saved.source?.answer !== source.answer) return null;
  return typeof saved.english?.question === "string" && typeof saved.english.answer === "string"
    ? saved.english : null;
}

async function translateCardText(source: CardText): Promise<CardText> {
  const question = splitFlashcardBibliography(source.question);
  const answer = splitFlashcardBibliography(source.answer);
  const draft = await desktop.vault.translateFlashcard({ question: question.body, answer: answer.body });
  return {
    question: [draft.question, question.bibliography].filter(Boolean).join("\n\n"),
    answer: [draft.answer, answer.bibliography].filter(Boolean).join("\n\n"),
  };
}

export function FlashcardLanguage({ id, question, answer, onSwitch, action, children }: {
  id: string;
  question: string;
  answer: string;
  onSwitch: () => void;
  action?: ReactNode;
  children: (text: CardText) => ReactNode;
}) {
  const [folder, setFolder] = useState<string | null>(null);
  const [english, setEnglish] = useState<CardText | null>(null);
  const [draft, setDraft] = useState<CardText | null>(null);
  const [showEnglish, setShowEnglish] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const source = { question, answer };

  useEffect(() => {
    let active = true;
    void (async () => {
      const vault = await desktop.vault.getPath();
      if (!vault || !active) return;
      const saved = await loadTranslation(vault, id, { question, answer });
      if (!active) return;
      setEnglish(saved);
      setFolder(vault);
    })().catch(() => { if (active) setError("Não foi possível ler a tradução salva."); });
    return () => { active = false; };
  }, [id, question, answer]);

  async function generate(): Promise<void> {
    setError("");
    if (!desktop.vault.canTranslateFlashcard()) {
      setError("Feche e reabra o NeuraLabs para carregar a integração de tradução.");
      return;
    }
    setBusy(true);
    try {
      setDraft(await translateCardText(source));
    } catch {
      setError("Não foi possível traduzir. Confira se o serviço local de tradução está ativo.");
    } finally {
      setBusy(false);
    }
  }

  async function save(): Promise<void> {
    if (!folder || !draft) return;
    setBusy(true);
    setError("");
    try {
      const result = await desktop.vault.writeFile(folder, translationPath(id), JSON.stringify({ source, english: draft }));
      if (!result.ok) throw new Error("Translation write failed");
      setEnglish(draft);
      setDraft(null);
      onSwitch();
      setShowEnglish(true);
    } catch {
      setError("Não foi possível salvar a tradução no vault.");
    } finally {
      setBusy(false);
    }
  }

  function choose(englishSelected: boolean): void {
    if (showEnglish !== englishSelected) onSwitch();
    setShowEnglish(englishSelected);
  }

  return (
    <>
      {(folder || action) && (
        <div className="mb-2 flex flex-wrap justify-end gap-1" aria-label="Ações do cartão">
          {folder && (english ? <>
            <Button size="sm" variant={showEnglish ? "ghost" : "secondary"} aria-pressed={!showEnglish} onClick={() => choose(false)}>PT</Button>
            <Button size="sm" variant={showEnglish ? "secondary" : "ghost"} aria-pressed={showEnglish} onClick={() => choose(true)}>EN</Button>
          </> : !draft && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void generate()}>
              {busy ? "Traduzindo…" : "Traduzir para inglês"}
            </Button>
          ))}
          {action}
        </div>
      )}
      {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
      {draft && (
        <section className="mb-3 min-w-0 rounded-lg border p-3" aria-label="Prévia da tradução">
          <p className="text-sm font-medium">Prévia em inglês</p>
          <MarkdownContent>{draft.question}</MarkdownContent>
          <MarkdownContent>{draft.answer}</MarkdownContent>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => void save()}>Salvar tradução</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDraft(null)}>Descartar</Button>
          </div>
        </section>
      )}
      {children(showEnglish && english ? english : source)}
    </>
  );
}
