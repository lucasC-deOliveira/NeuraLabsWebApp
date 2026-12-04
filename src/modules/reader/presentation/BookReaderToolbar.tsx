import type { ReactElement, ReactNode } from "react";
import { BookOpenIcon, ChevronLeftIcon, ChevronRightIcon, ClipboardIcon, Columns3Icon, FileTextIcon, SlidersHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type BookReaderMode = "pdf" | "transcriptions" | "compare";

const readerModes = [
  { id: "pdf", label: "PDF original", Icon: BookOpenIcon },
  { id: "transcriptions", label: "Transcrições e grafos", Icon: FileTextIcon },
  { id: "compare", label: "Lado a lado", Icon: Columns3Icon },
] as const;

interface BookReaderToolbarProps {
  mode: BookReaderMode;
  onMode: (mode: BookReaderMode) => void;
  page: number;
  pageCount: number;
  scale: number;
  onPage: (page: number) => void;
  onScale: (scale: number) => void;
  hasSelection: boolean;
  onCopy: () => void;
  showTools: boolean;
  onTools: () => void;
  assistant: ReactNode;
}

/** Groups reading modes and controls without moving the current page. */
export function BookReaderToolbar(props: BookReaderToolbarProps): ReactElement {
  const reading = props.mode !== "transcriptions";
  return (
    <div className="sticky top-14 z-20 rounded-xl border bg-card shadow-sm md:top-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
        <div role="group" aria-label="Modo de leitura" className="flex flex-wrap gap-1 rounded-lg bg-muted/60 p-1">
          {readerModes.map(({ id, label, Icon }) => (
            <Button key={id} type="button" size="sm" variant={props.mode === id ? "secondary" : "ghost"}
              aria-pressed={props.mode === id} className={props.mode === id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}
              onClick={() => props.onMode(id)}><Icon />{label}</Button>
          ))}
        </div>
        {reading && <div className="flex flex-wrap items-center gap-1">
          {props.assistant}
          <Button size="sm" variant={props.showTools ? "secondary" : "ghost"} aria-expanded={props.showTools}
            onClick={props.onTools}><SlidersHorizontalIcon /> Ferramentas do PDF</Button>
        </div>}
      </div>
      {reading && <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2">
        <PageStepper page={props.page} pageCount={props.pageCount} onPage={props.onPage} />
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Zoom
            <select aria-label="Zoom do PDF" className="h-8 rounded-md border bg-background px-2 text-sm text-foreground"
              value={props.scale} onChange={(event) => props.onScale(Number(event.target.value))}>
              {[0.7, 1, 1.25, 1.5, 2].map((level) => <option key={level} value={level}>{Math.round(level * 100)}%</option>)}
            </select>
          </label>
          <Button size="sm" variant="ghost" disabled={!props.hasSelection} onClick={props.onCopy}>
            <ClipboardIcon /> Copiar citação
          </Button>
        </div>
      </div>}
    </div>
  );
}

function PageStepper({ page, pageCount, onPage }: Pick<BookReaderToolbarProps, "page" | "pageCount" | "onPage">): ReactElement {
  return (
    <div className="flex items-center gap-1.5" aria-label="Navegação do livro">
      <Button variant="outline" size="icon-sm" aria-label="Página anterior" disabled={page <= 1}
        onClick={() => onPage(page - 1)}><ChevronLeftIcon /></Button>
      <form key={page} className="flex items-center gap-1.5" onSubmit={(event) => {
        event.preventDefault();
        onPage(Number(new FormData(event.currentTarget).get("page")));
      }}>
        <Input type="number" name="page" aria-label="Página do PDF" defaultValue={page}
          min={1} max={pageCount} className="h-8 w-16 text-center tabular-nums" />
        <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">de {pageCount}</span>
        <Button variant="ghost" type="submit" size="sm">Ir</Button>
      </form>
      <Button variant="outline" size="icon-sm" aria-label="Próxima página" disabled={page >= pageCount}
        onClick={() => onPage(page + 1)}><ChevronRightIcon /></Button>
    </div>
  );
}
