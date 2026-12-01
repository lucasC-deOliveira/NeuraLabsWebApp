import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ExamPdfPages } from "@/components/exam-original-view";
import { openLocalPdf, readPdfPageTexts, type LocalPdf } from "@/lib/pdf-reader";
import { drawPdfQuestionBand, previewPdfQuestion, type PdfQuestionPreview } from "@/lib/pdf-question-preview";
import type { PdfQuestionBand } from "@/lib/pdf-question-band";
import type { ParsedQuestaoPreview } from "../../domain/prova.types";
import { ParsedQuestaoRow } from "./ParsedQuestaoRow";

interface ReviewPdfSession {
  controller: AbortController;
  loaded: Promise<{ book: LocalPdf; texts: string[] }>;
}

function startReviewPdf(file: File): ReviewPdfSession {
  const controller = new AbortController();
  const { signal } = controller;
  const loaded = file.arrayBuffer().then((bytes) => openLocalPdf(new Uint8Array(bytes), signal))
    .then(async (book) => ({ book, texts: await readPdfPageTexts(book, signal) }));
  return { controller, loaded };
}

interface ReviewSource {
  question: ParsedQuestaoPreview;
  document: ReviewPdfSession;
}

/** Shows extracted questions and opens their PDF source on demand, e.g. <ExamQuestionSourceReview file={pdf} questions={items} onRemove={remove} />. */
export function ExamQuestionSourceReview({ file, questions, onRemove }: {
  file: File | null;
  questions: ParsedQuestaoPreview[];
  onRemove: (index: number) => void;
}) {
  const session = useRef<ReviewPdfSession | null>(null);
  const [source, setSource] = useState<ReviewSource | null>(null);
  useEffect(() => (): void => {
    session.current?.controller.abort();
    session.current = null;
  }, [file]);
  const open = (question: ParsedQuestaoPreview): void => {
    if (!file) return;
    session.current ??= startReviewPdf(file);
    setSource({ question, document: session.current });
  };
  return (
    <>
      <div className="max-h-[500px] space-y-1.5 overflow-y-auto pr-1">
        {questions.map((question, index) => (
          <ParsedQuestaoRow key={index} q={question} onRemove={() => onRemove(index)} onViewSource={file ? open : undefined} />
        ))}
      </div>
      {source && <ExamQuestionSourceDialog key={source.question.numero} source={source} close={() => setSource(null)} />}
    </>
  );
}

function ExamQuestionSourceDialog({ source, close }: { source: ReviewSource; close: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="max-h-[90dvh] min-w-0 overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="pr-8">
          <DialogTitle>Questão {source.question.numero} no PDF original</DialogTitle>
        </DialogHeader>
        <ExamQuestionSourceBody source={source} />
      </DialogContent>
    </Dialog>
  );
}

type SourceView = { book: LocalPdf; preview: PdfQuestionPreview } | "failed" | null;

function ExamQuestionSourceBody({ source }: { source: ReviewSource }) {
  const [view, setView] = useState<SourceView>(null);
  useEffect(() => {
    let current = true;
    void source.document.loaded.then(async ({ book, texts }) => {
      const preview = await previewPdfQuestion(book, texts, source.question);
      if (current) setView({ book, preview });
    }).catch(() => { if (current) setView("failed"); });
    return (): void => { current = false; };
  }, [source]);
  if (!view) return <p role="status">Localizando a questão no PDF original…</p>;
  if (view === "failed") return <p role="alert">Não foi possível abrir o PDF original.</p>;
  return <LocatedQuestion book={view.book} preview={view.preview} />;
}

function LocatedQuestion({ book, preview }: { book: LocalPdf; preview: PdfQuestionPreview }) {
  const [fullPage, setFullPage] = useState(false);
  const { page, band } = preview;
  return (
    <div className="min-w-0 space-y-3">
      {band && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">Página {page} do PDF</p>
          <Button variant="outline" size="sm" onClick={() => setFullPage(!fullPage)}>
            {fullPage ? "Voltar ao recorte" : "Ver página inteira"}
          </Button>
        </div>
      )}
      {!page && <p className="text-sm text-muted-foreground">Não foi possível localizar a questão automaticamente. Navegue pelo PDF para encontrá-la.</p>}
      {band && page && !fullPage
        ? <QuestionCrop book={book} page={page} band={band} onFailure={() => setFullPage(true)} />
        : <ExamPdfPages book={book} initialPage={page ?? 1} />}
    </div>
  );
}

function QuestionCrop({ book, page, band, onFailure }: {
  book: LocalPdf; page: number; band: PdfQuestionBand; onFailure: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const surface = canvas.current;
    if (!surface) return;
    const controller = new AbortController();
    const { signal } = controller;
    void book.getPage(page).then((pdfPage) => drawPdfQuestionBand(pdfPage, band, surface, signal))
      .then(() => { if (!signal.aborted) setReady(true); })
      .catch(() => { if (!signal.aborted) onFailure(); });
    return (): void => controller.abort();
  }, [book, page, band, onFailure]);
  return (
    <div className="overflow-auto rounded-md bg-muted/50 p-2">
      {!ready && <p role="status">Renderizando o recorte…</p>}
      <canvas ref={canvas} aria-label={`Recorte da questão na página ${page}`} className={`mx-auto block h-auto w-full ${ready ? "" : "invisible"}`} />
    </div>
  );
}
