import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { FileTextIcon, Maximize2Icon, Minimize2Icon, NetworkIcon, ScrollTextIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SyncedBookTranscription } from "./SyncedBookTranscription";
import { SyncedBookGraph } from "./SyncedBookGraph";
import type { TranscriptionEvidence } from "./TranscriptionEvidenceHighlight";
import { FullBookGraphPane } from "./FullBookGraphPane";

type BookPane = "pdf" | "transcription" | "graph";

/** Displays the PDF, its transcript and its graph at the same physical page. */
export function BookReviewPanes({ book, page, pdf }: { book: string; page: number; pdf: ReactNode }): ReactElement {
  const [highlight, setHighlight] = useState<{ page: number; evidence: TranscriptionEvidence | null }>({ page, evidence: null });
  const [fullGraph, setFullGraph] = useState(false);
  const [expanded, setExpanded] = useState<BookPane | null>(null);
  if (highlight.page !== page) setHighlight({ page, evidence: null });
  const onEvidence = useCallback((evidence: TranscriptionEvidence | null): void => {
    setHighlight({ page, evidence });
  }, [page]);
  const paneLayout = (pane: BookPane): BookPaneLayout => ({
    expanded: expanded === pane,
    hidden: expanded !== null && expanded !== pane,
    onExpand: () => setExpanded((current) => current === pane ? null : pane),
  });
  return (
    <div className={`grid min-w-0 items-start gap-3 ${expanded ? "" : fullGraph
      ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" : "lg:grid-cols-3"}`}>
      <div className={fullGraph && !expanded ? "grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-1" : "contents"}>
        <BookPagePane title="PDF original" icon={FileTextIcon} page={page} compact={fullGraph} layout={paneLayout("pdf")}>{pdf}</BookPagePane>
        <BookPagePane title="Transcrição" icon={ScrollTextIcon} page={page} compact={fullGraph} layout={paneLayout("transcription")}><SyncedBookTranscription book={book} page={page}
          evidence={highlight.page === page ? highlight.evidence : null} /></BookPagePane>
      </div>
      <BookPagePane title="Grafo" icon={NetworkIcon} page={page} editor={fullGraph} layout={paneLayout("graph")} action={<Button size="sm" variant="outline" aria-pressed={fullGraph}
        onClick={() => { setFullGraph(!fullGraph); onEvidence(null); }}>
        {fullGraph ? "Voltar à prévia" : "Grafo completo"}
      </Button>}>
        {fullGraph ? <FullBookGraphPane book={book} page={page} onEvidence={onEvidence} />
          : <SyncedBookGraph book={book} page={page} onEvidence={onEvidence} expanded={expanded === "graph"} />}
      </BookPagePane>
    </div>
  );
}

interface BookPaneLayout {
  expanded: boolean;
  hidden: boolean;
  onExpand: () => void;
}

function BookPagePane({ title, icon: Icon, page, action, children, compact, editor, layout }: {
  title: string; icon?: LucideIcon; page: number; action?: ReactNode; children: ReactNode;
  compact?: boolean; editor?: boolean; layout: BookPaneLayout;
}): ReactElement {
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => { if (content.current) content.current.scrollTop = 0; }, [page]);
  return (
    <section hidden={layout.hidden} className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b bg-muted/25 px-3 py-2 text-sm">
        <h3 className="flex items-center gap-2 font-medium">{Icon && <Icon className="size-4 text-muted-foreground" />}{title}</h3>
        <span className="ml-auto whitespace-nowrap text-xs tabular-nums text-muted-foreground">Página {page}</span>
        {action}
        <ExpandBookPaneButton title={title} layout={layout} />
      </div>
      <div ref={content} data-book-pane-scroll className={editor ? "min-w-0 overflow-hidden"
        : `min-h-44 overflow-auto px-3 py-2 text-sm ${compact && !layout.expanded ? "max-h-[32dvh]" : "max-h-[70dvh]"}`}>
        {children}
      </div>
    </section>
  );
}

function ExpandBookPaneButton({ title, layout }: { title: string; layout: BookPaneLayout }): ReactElement {
  const label = layout.expanded ? "Voltar à leitura lado a lado" : `Expandir ${title}`;
  return (
    <Button size="icon-sm" variant="ghost" title={label} aria-label={label} aria-pressed={layout.expanded}
      onClick={layout.onExpand}>
      {layout.expanded ? <Minimize2Icon /> : <Maximize2Icon />}
    </Button>
  );
}
