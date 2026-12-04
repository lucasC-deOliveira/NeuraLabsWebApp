import { useEffect, useMemo, useState, type ReactElement } from "react";
import { ArrowLeftIcon, BookOpenIcon, ClipboardIcon, FileTextIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/components/link";
import { useSearchParams } from "@/lib/navigation";
import { useLocation } from "react-router-dom";
import { desktop, isDesktop } from "@/lib/vault-bridge";
import { toast } from "sonner";
import { formatReaderCitation, type ReaderPassage } from "../domain/reader-citation";
import { searchReaderPages } from "../application/search-reader-pages";
import type { LocalPdf } from "@/lib/pdf-reader";
import { useLocalPdf } from "./use-local-pdf";
import { PdfPageView } from "@/components/pdf-page-view";
import { LibraryShelf, type LibraryFile } from "./LibraryShelf";
import { ReaderOcrPanel } from "./ReaderOcrPanel";
import { useReaderOcr } from "./use-reader-ocr";
import { AddLibraryBook } from "./AddLibraryBook";
import { BookTranscriptions } from "./BookTranscriptions";
import { BookReaderToolbar, type BookReaderMode } from "./BookReaderToolbar";
import { BookReviewPanes } from "./BookReviewPanes";
import { ReaderPageAssistant } from "./ReaderPageAssistant";
import { readAssistantPage } from "../infra/read-assistant-page";

export default function BibliographyReaderPage(): ReactElement {
  return (
    <main className="mx-auto w-full max-w-[100rem] space-y-5 px-4 py-6 sm:px-6">
      {isDesktop() ? <LocalBibliography /> : <p>O leitor de arquivos do vault está disponível no app desktop.</p>}
    </main>
  );
}

function LocalBibliography(): ReactElement {
  const sourceBook = useSearchParams().get("book");
  const [files, setFiles] = useState<LibraryFile[]>();
  const [selected, setSelected] = useState<LibraryFile | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void desktop.vault.listLibraryPdfs().then(
      (library) => {
        if (!active) return;
        setFiles(library);
        if (sourceBook) setSelected(library.find((file) => file.path === sourceBook) ?? null);
      },
      () => { if (active) setFailed(true); },
    );
    return (): void => { active = false; };
  }, [sourceBook]);
  const addToShelf = (file: LibraryFile): void => {
    setFailed(false);
    setFiles((current) => [...(current ?? []).filter(({ path }) => path !== file.path), file]
      .sort((left, right) => left.name.localeCompare(right.name, "pt-BR")));
  };
  return (
    <>
      {!selected && <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-semibold"><BookOpenIcon className="size-6" /> Biblioteca</h1>
        <AddLibraryBook onAdded={addToShelf} />
      </div>}
      {failed && <p role="alert">Não foi possível abrir a bibliografia do vault.</p>}
      <MissingBibliographyBook source={sourceBook} files={files} />
      {!files && !failed && <p role="status">Carregando bibliografia…</p>}
      {files?.length === 0 && (
        <p>Nenhum PDF encontrado em <code>Resources/Bibliografia/Arquivos</code>. Confira o vault selecionado em <Link href="/settings" className="underline">Configurações</Link>.</p>
      )}
      {files && files.length > 0 && (
        <div hidden={Boolean(selected)}><LibraryShelf files={files} onOpen={setSelected} /></div>
      )}
      {selected && (
        <section className="space-y-4">
          <header className="min-w-0 rounded-xl border bg-card px-4 py-3 sm:px-5">
            <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={() => setSelected(null)}>
              <ArrowLeftIcon /> Biblioteca
            </Button>
            <div className="mt-2 flex min-w-0 items-start gap-3">
              <div aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <FileTextIcon className="size-5" />
              </div>
              <h1 className="min-w-0 self-center text-lg font-semibold leading-tight [overflow-wrap:anywhere] sm:text-2xl">
                {selected.name.replace(/\.pdf$/iu, "").replace(/_/gu, " ")}
              </h1>
            </div>
          </header>
          <OpenDocument key={selected.path} file={selected} />
        </section>
      )}
    </>
  );
}

function MissingBibliographyBook({ source, files }: { source: string | null; files: LibraryFile[] | undefined }): ReactElement | null {
  if (!source || !files || files.some(({ path }) => path === source)) return null;
  return <p role="alert">O livro citado não está neste vault.</p>;
}

function OpenDocument({ file }: { file: LibraryFile }): ReactElement {
  const { book, error } = useLocalPdf(file.path);
  const citation = useSearchParams();
  const { key } = useLocation();
  if (error) return <p role="alert">Não foi possível ler este PDF. Confira se o arquivo pode ser aberto e se está desbloqueado.</p>;
  if (!book) return <p role="status">Abrindo PDF…</p>;
  return <DocumentReader key={citation.has("transcription") ? key : file.path} book={book} name={file.name}
    relative={file.path} initialPage={Number(citation.get("page"))} linkedTranscription={citation.has("transcription")} />;
}

function DocumentReader({ book, name, relative, initialPage, linkedTranscription }: {
  book: LocalPdf; name: string; relative: string; initialPage: number; linkedTranscription: boolean;
}): ReactElement {
  const [page, setPage] = useState(() => Number.isInteger(initialPage) && initialPage >= 1 && initialPage <= book.pageCount ? initialPage : 1);
  const [scale, setScale] = useState(1);
  const [selection, setSelection] = useState("");
  const [mode, setMode] = useState<BookReaderMode>(linkedTranscription ? "transcriptions" : "pdf");
  const [showTools, setShowTools] = useState(false);
  const ocr = useReaderOcr(book, relative);
  const source = useMemo(() => {
    const pages = new Map(ocr.cache?.pages.map((entry) => [entry.page, entry.text]));
    return {
      pageCount: book.pageCount,
      readPageText: async (number: number): Promise<string> => {
        const recognized = pages.get(number);
        const native = await book.readPageText(number).catch(() => "");
        return recognized ? `${native}\n${recognized}` : native;
      },
    };
  }, [book, ocr.cache]);
  const goTo = (next: number): void => {
    if (!Number.isInteger(next) || next < 1 || next > book.pageCount) return;
    setPage(next);
    setSelection("");
  };
  const pdf = <PdfPageView key={`${page}:${scale}`} book={book} page={page} scale={scale} fitWidth onSelection={setSelection} />;
  return (
    <div className="min-w-0 space-y-4">
      <BookReaderToolbar mode={mode} page={page} pageCount={book.pageCount} scale={scale}
        onMode={(next) => { setMode(next); setSelection(""); }}
        onPage={goTo} onScale={(next) => { setScale(next); setSelection(""); }}
        hasSelection={Boolean(selection)} onCopy={() => copyPassage(name, { page, excerpt: selection })}
        showTools={showTools} onTools={() => setShowTools(!showTools)}
        assistant={<ReaderPageAssistant book={relative} page={page} pageCount={book.pageCount} selection={selection}
          readPage={() => readAssistantPage(relative, page, () => source.readPageText(page))} />} />
      {mode === "transcriptions" && <BookTranscriptions book={relative} />}
      {mode !== "transcriptions" && (
        <div className={showTools && mode === "pdf" ? "grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]" : "grid min-w-0 gap-4"}>
          {showTools && (
            <aside className={mode === "pdf" ? "order-first grid min-w-0 gap-3 sm:grid-cols-2 xl:order-last xl:grid-cols-1" : "grid min-w-0 gap-3 sm:grid-cols-2"}
              aria-label="Ferramentas do PDF">
              <DocumentSearch book={source} name={name} onPage={goTo} />
              <ReaderOcrPanel key={page} book={book} page={page} relative={relative}
                result={ocr.cache?.pages.find((entry) => entry.page === page)}
                available={Boolean(ocr.cache)} pendingPage={ocr.pendingPage} failed={ocr.failed}
                runningBook={ocr.runningBook} onRecognizeBook={ocr.recognizeBook} onStop={ocr.stop}
                onRecognize={ocr.recognize} onCopy={(excerpt) => copyPassage(name, { page, excerpt })} />
            </aside>
          )}
          {mode === "compare" ? <BookReviewPanes book={relative} page={page} pdf={pdf} /> : (
            <section aria-label="PDF original" className="min-w-0 overflow-hidden rounded-xl border bg-muted/35 p-2 sm:p-4">
              <div className="mx-auto max-w-[54rem]">{pdf}</div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function copyPassage(name: string, passage: ReaderPassage): void {
  void navigator.clipboard.writeText(formatReaderCitation(name, passage)).then(
    () => toast.success("Citação copiada."),
    () => toast.error("Não foi possível copiar a citação."),
  );
}

type SearchableDocument = Pick<LocalPdf, "pageCount" | "readPageText">;

function DocumentSearch({ book, name, onPage }: { book: SearchableDocument; name: string; onPage: (page: number) => void }): ReactElement {
  const [phrase, setPhrase] = useState("");
  const [query, setQuery] = useState("");
  return (
    <aside className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="font-semibold">Buscar neste documento</h2>
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setQuery(phrase.trim()); }}>
        <Input aria-label="Texto para buscar" value={phrase} onChange={(event) => setPhrase(event.target.value)} required />
        <Button type="submit">Buscar</Button>
      </form>
      {query && <SearchResults key={query} query={query} book={book} name={name} onPage={onPage} />}
    </aside>
  );
}

function SearchResults({ query, book, name, onPage }: { query: string; book: SearchableDocument; name: string; onPage: (page: number) => void }): ReactElement {
  const [matches, setMatches] = useState<ReaderPassage[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const execution = new AbortController();
    const { signal } = execution;
    void searchReaderPages(book, query, signal).then(
      (passages) => { if (!signal.aborted) setMatches(passages); },
      () => { if (!signal.aborted) setFailed(true); },
    );
    return (): void => execution.abort();
  }, [book, query]);
  if (failed) return <p role="alert">Não foi possível buscar neste documento.</p>;
  if (!matches) return <p role="status">Buscando nas páginas…</p>;
  if (matches.length === 0) return <p className="text-sm text-muted-foreground">Nenhum trecho encontrado.</p>;
  return (
    <ul className="max-h-[34rem] space-y-3 overflow-auto">
      {matches.map((passage) => (
        <li key={passage.page} className="space-y-1 border-b pb-2 text-sm last:border-0">
          <Button size="sm" variant="ghost" onClick={() => onPage(passage.page)}>Página {passage.page}</Button>
          <p>{passage.excerpt}</p>
          <Button size="sm" variant="ghost" onClick={() => copyPassage(name, passage)}><ClipboardIcon /> Copiar trecho</Button>
        </li>
      ))}
    </ul>
  );
}
