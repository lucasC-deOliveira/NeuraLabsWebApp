import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FileTextIcon } from "lucide-react";
import type { ArchivedExamIndex, ExamOriginalFile, ExamOriginalIndex, ExamOriginalKind } from "@contracts/exam-originals";
import { isExamPdf, loadArchivedExamIndexes, loadExamOriginal, loadExamOriginalIndex, recoverExamQuestionPages } from "@/lib/exam-originals";
import type { ExamQuestionSource } from "@/lib/exam-source-pages";
import { openLocalPdf, type LocalPdf } from "@/lib/pdf-reader";
import { desktop, isDesktop } from "@/lib/vault-bridge";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PdfPageView } from "@/components/pdf-page-view";

export interface ExamOriginalSelection {
  kind: ExamOriginalKind;
  page?: number;
}

interface LinkedExamPage {
  examId: string;
  exam: string;
  page: number;
}

function indexQuestionSources(exams: ArchivedExamIndex[]): Map<string, LinkedExamPage[]> {
  const questions = new Map<string, LinkedExamPage[]>();
  for (const { examId, exam, questionPages } of exams) {
    if (!isExamPdf(exam)) continue;
    for (const [id, page] of Object.entries(questionPages)) {
      if (!Number.isSafeInteger(page) || page < 1) continue;
      const sources = questions.get(id) ?? [];
      sources.push({ examId, exam, page });
      questions.set(id, sources);
    }
  }
  return questions;
}

/** Links archived exams and their verified physical pages, e.g. useArchivedExamLinks(). */
export function useArchivedExamLinks(enabled = true): {
  dialog: ReactNode;
  examSource: (examId: string) => ReactNode;
  questionSource: (questionId: string, examId?: string) => ReactNode;
} {
  const [indexes, setIndexes] = useState<ArchivedExamIndex[]>([]);
  const [active, setActive] = useState<{ examId: string; selection: ExamOriginalSelection } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    void loadArchivedExamIndexes().then((sources) => { if (current) setIndexes(sources); }).catch(() => undefined);
    return (): void => { current = false; };
  }, [enabled]);
  const byExam = useMemo(() => new Set(indexes.map(({ examId }) => examId)), [indexes]);
  const byQuestion = useMemo(() => indexQuestionSources(indexes), [indexes]);
  const show = (examId: string, selection: ExamOriginalSelection): void => setActive({ examId, selection });
  return {
    dialog: enabled && active && <ExamOriginalDialog examId={active.examId} selection={active.selection} onClose={() => setActive(null)} />,
    examSource: (examId) => byExam.has(examId) && (
      <Button type="button" size="sm" variant="outline" onClick={() => show(examId, { kind: "exam" })}>
        <FileTextIcon /> Abrir prova original
      </Button>
    ),
    questionSource: (questionId, examId) => (
      (byQuestion.get(questionId) ?? []).filter((source) => !examId || source.examId === examId)
        .map((source, _, sources) => <ExamQuestionPageButton key={source.examId} page={source.page}
          documentName={sources.length > 1 ? source.exam : undefined} onOpen={(selection) => show(source.examId, selection)} />)
    ),
  };
}

function useExamOriginalIndex(id: string): ExamOriginalIndex | null {
  const [loaded, setLoaded] = useState<{ id: string; index: ExamOriginalIndex | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let current = true;
    void loadExamOriginalIndex(id).then(
      (index) => { if (current) setLoaded({ id, index }); },
      () => { if (current) setLoaded({ id, index: null }); },
    );
    return (): void => { current = false; };
  }, [id]);
  return loaded?.id === id ? loaded.index : null;
}

/** Supplies source controls and page links for an exam, e.g. useExamOriginalActions(prova.id). */
export function useExamOriginalActions(id: string, questions?: ExamQuestionSource[]): {
  documents: ReactNode;
  questionSource: (questionId: string) => ReactNode;
} {
  const index = useExamOriginalIndex(id);
  const recovered = useRecoveredExamPages(id, index, questions);
  const [active, setActive] = useState<{ id: string; selection: ExamOriginalSelection } | null>(null);
  const open = (selection: ExamOriginalSelection): void => setActive({ id, selection });
  return {
    documents: index && (
      <div className="mb-4">
        <ExamOriginalButtons index={index} onOpen={open} />
        {active?.id === id && <ExamOriginalDialog examId={id} selection={active.selection} onClose={() => setActive(null)} />}
      </div>
    ),
    questionSource: (questionId) => <ExamQuestionPageButton page={index?.questionPages[questionId] ?? recovered?.[questionId]} onOpen={open} />,
  };
}

function useRecoveredExamPages(id: string, index: ExamOriginalIndex | null, questions?: ExamQuestionSource[]) {
  const [result, setResult] = useState<{ id: string; pages: Record<string, number> } | null>(null);
  useEffect(() => {
    if (!index || !isExamPdf(index.exam)) return;
    const missing = questions?.filter(({ id: questionId }) => !index.questionPages[questionId]);
    if (!missing?.length) return;
    const controller = new AbortController();
    void recoverExamQuestionPages(id, missing, controller.signal).then((pages) => {
      if (!controller.signal.aborted) setResult({ id, pages });
    }).catch(() => undefined);
    return (): void => controller.abort();
  }, [id, index, questions]);
  return result?.id === id ? result.pages : undefined;
}

interface ExamOriginalButtonsProps {
  index: ExamOriginalIndex;
  onOpen: (selection: ExamOriginalSelection) => void;
}

export function ExamOriginalButtons({ index, onOpen }: ExamOriginalButtonsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => onOpen({ kind: "exam" })}>Abrir prova original</Button>
      {index.answerKey && (
        <Button variant="outline" size="sm" onClick={() => onOpen({ kind: "answerKey" })}>Abrir gabarito original</Button>
      )}
    </div>
  );
}

export function ExamQuestionPageButton({ page, documentName, onOpen }: {
  page?: number;
  documentName?: string;
  onOpen: ExamOriginalButtonsProps["onOpen"];
}) {
  if (!Number.isSafeInteger(page) || !page || page < 1) return null;
  return (
    <Button variant="link" className="h-auto whitespace-normal p-0 text-left" size="sm" onClick={(event) => {
      event.stopPropagation();
      onOpen({ kind: "exam", page });
    }}>
      Ver página {page} {documentName ? `de ${documentName}` : "da prova"}
    </Button>
  );
}

interface ExamOriginalDialogProps {
  examId: string;
  selection: ExamOriginalSelection;
  onClose: () => void;
}

type OriginalPreview =
  | { url: string; file: ExamOriginalFile; pdf: LocalPdf | null }
  | "failed"
  | null;

async function examPreview(file: ExamOriginalFile, signal: AbortSignal): Promise<NonNullable<Exclude<OriginalPreview, "failed">>> {
  const pdf = isExamPdf(file.name) ? await openLocalPdf(file.bytes.slice(), signal).catch(() => null) : null;
  signal.throwIfAborted();
  const url = URL.createObjectURL(new Blob([new Uint8Array(file.bytes)]));
  return { url, file, pdf };
}

function useExamOriginalPreview(examId: string, kind: ExamOriginalKind): OriginalPreview {
  const [preview, setPreview] = useState<OriginalPreview>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    let pdf: LocalPdf | null = null;
    const load = async (): Promise<void> => {
      const file = await loadExamOriginal(examId, kind);
      signal.throwIfAborted();
      if (!file) { setPreview("failed"); return; }
      const loaded = await examPreview(file, signal);
      if (signal.aborted) { loaded.pdf?.close(); URL.revokeObjectURL(loaded.url); return; }
      url = loaded.url;
      pdf = loaded.pdf;
      setPreview(loaded);
    };
    void load().catch(() => { if (!signal.aborted) setPreview("failed"); });
    return (): void => {
      controller.abort();
      pdf?.close();
      if (url) URL.revokeObjectURL(url);
    };
  }, [examId, kind]);
  return preview;
}

/** Opens an archived source in a dialog, e.g. <ExamOriginalDialog examId={id} selection={selection} onClose={close} />. */
export function ExamOriginalDialog({ examId, selection, onClose }: ExamOriginalDialogProps) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90dvh] min-w-0 overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="pr-8">
          <DialogTitle>{selection.page !== undefined
            ? `Página ${selection.page} da prova`
            : selection.kind === "exam" ? "Prova original" : "Gabarito original"}</DialogTitle>
        </DialogHeader>
        <ExamOriginalBody key={`${examId}:${selection.kind}:${selection.page ?? 1}`} examId={examId} selection={selection} />
      </DialogContent>
    </Dialog>
  );
}

function ExamOriginalBody({ examId, selection }: Pick<ExamOriginalDialogProps, "examId" | "selection">) {
  const preview = useExamOriginalPreview(examId, selection.kind);
  if (!preview) return <p role="status">Carregando arquivo original…</p>;
  if (preview === "failed") return <p role="alert">Não foi possível acessar o arquivo original neste dispositivo.</p>;
  if (selection.page !== undefined) {
    return preview.pdf
      ? <ExamPdfSinglePage book={preview.pdf} page={selection.page} />
      : <p role="alert">A página vinculada só pode ser aberta no PDF original.</p>;
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <a href={preview.url} download={preview.file.name} className="max-w-full break-all text-primary underline">
          Baixar {preview.file.name}
        </a>
        {isDesktop() && /\.docx$/i.test(preview.file.name) && <OpenExamWord examId={examId} kind={selection.kind} />}
      </div>
      {preview.pdf && <ExamPdfPages book={preview.pdf} initialPage={1} />}
      {/\.txt$/i.test(preview.file.name) && (
        <pre className="max-h-[65dvh] overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-3">
          {new TextDecoder().decode(preview.file.bytes)}
        </pre>
      )}
    </>
  );
}

/** Displays one physical page, e.g. <ExamPdfSinglePage book={book} page={4} />. */
export function ExamPdfSinglePage({ book, page }: { book: LocalPdf; page: number }) {
  if (!Number.isSafeInteger(page) || page < 1 || page > book.pageCount) {
    return <p role="alert">A página vinculada não foi encontrada no PDF original.</p>;
  }
  return <PdfPageView key={page} book={book} page={page} scale={1} fitWidth onSelection={() => undefined} />;
}

function OpenExamWord({ examId, kind }: { examId: string; kind: ExamOriginalKind }) {
  const open = async (): Promise<void> => {
    const opened = await desktop.vault.openExamWord(examId, kind).catch(() => false);
    if (!opened) toast.error("Não foi possível abrir o DOCX. Você pode baixar o original.");
  };
  return <Button variant="outline" size="sm" onClick={() => void open()}>Abrir no aplicativo do sistema</Button>;
}

/** Renders the original PDF with page navigation, e.g. <ExamPdfPages book={book} initialPage={2} />. */
export function ExamPdfPages({ book, initialPage }: { book: LocalPdf; initialPage: number }) {
  const [page, setPage] = useState(Math.min(initialPage, book.pageCount));
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</Button>
        <span aria-live="polite">Página {page} de {book.pageCount}</span>
        <Button variant="outline" size="sm" disabled={page === book.pageCount} onClick={() => setPage(page + 1)}>Próxima</Button>
      </div>
      <PdfPageView key={page} book={book} page={page} scale={1} fitWidth onSelection={() => undefined} />
    </div>
  );
}
