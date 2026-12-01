import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AppWindowIcon, TimerIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { usePomodoro } from "@/components/page-header/PomodoroProvider";
import { desktop, isDesktop, type PomodoroDockSide } from "@/lib/vault-bridge";
import { openStudyWidget, type StudyWidgetHost } from "@/lib/study-widget-host";
import { DeckReadingDialog } from "./DeckReadingDialog";

interface DeckStudyWindowProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  header: (floating: boolean, widgetAction?: ReactNode) => ReactNode;
  children: ReactNode;
}

/** Presents the same study session in the deck dialog or a native floating window. */
export function DeckStudyWindow({ open, onOpenChange, header, children }: DeckStudyWindowProps) {
  const [widget, setWidget] = useState<StudyWidgetHost | null>(null);
  const [widgetError, setWidgetError] = useState(false);
  const [previousOpen, setPreviousOpen] = useState(open);
  const host = useRef<StudyWidgetHost | null>(null);
  if (open !== previousOpen) {
    setPreviousOpen(open);
    setWidget(null);
    setWidgetError(false);
  }
  const restore = (): void => {
    host.current?.dispose();
    host.current = null;
    setWidget(null);
  };

  useEffect(() => {
    if (!open) return;
    return (): void => {
      host.current?.dispose();
      host.current = null;
    };
  }, [open]);

  const detach = (): void => {
    const opened = openStudyWidget(window, restore);
    if (!opened) { setWidgetError(true); return; }
    host.current = opened;
    setWidget(opened);
    setWidgetError(false);
  };
  if (open && widget) {
    return createPortal(
      <section className="flex h-dvh min-w-0 flex-col overflow-hidden bg-background text-foreground" aria-label="Widget de estudo">
        <div className="flex shrink-0 items-start gap-3 border-b bg-card px-4 py-3 [-webkit-app-region:drag]">
          <div className="min-w-0 flex-1">{header(true)}</div>
          <div className="flex shrink-0 items-center gap-1 [-webkit-app-region:no-drag]">
            <SummonPomodoro />
            <Button variant="ghost" size="icon-sm" aria-label="Fechar widget" onClick={restore}>
              <XIcon className="size-4" />
            </Button>
          </div>
        </div>
        <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain [scrollbar-width:none]">
          <div className="mx-auto w-full max-w-2xl px-3 py-3 [overflow-wrap:anywhere] max-[390px]:[&_[data-study-grades]]:grid-cols-2 sm:px-5 sm:py-4">
            {children}
          </div>
        </div>
        <div className="flex shrink-0 justify-end border-t bg-card px-3 py-2">
          <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => { restore(); onOpenChange(false); }}>
            Encerrar estudo
          </Button>
        </div>
      </section>,
      widget.target,
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DeckReadingDialog header={
        <>
          {header(false, isDesktop() ? (
            <Button className="h-auto w-fit gap-1.5 px-1 py-1 text-xs text-muted-foreground" size="sm" variant="ghost" onClick={detach}>
              <AppWindowIcon className="size-3.5" /> Abrir como widget
            </Button>
          ) : undefined)}
          {widgetError && <p role="alert" className="mt-2 text-sm text-destructive">Não foi possível abrir o widget de estudo.</p>}
        </>
      }>
        {children}
      </DeckReadingDialog>
    </Dialog>
  );
}

const dockSideLabels = { bottom: "Embaixo", top: "Em cima", left: "À esquerda", right: "À direita" } as const;
const dockPreference = "neuralabs.pomodoro.dock-side";

function loadDockSide(): PomodoroDockSide {
  const saved = localStorage.getItem(dockPreference);
  return saved && Object.hasOwn(dockSideLabels, saved) ? saved as PomodoroDockSide : "bottom";
}

function SummonPomodoro() {
  const { studyOwnsWidget, toggleStudyWidget } = usePomodoro();
  const [error, setError] = useState<string | null>(null);
  const [side, setSide] = useState(loadDockSide);
  const toggleLabel = studyOwnsWidget ? "Fechar Pomodoro do estudo" : "Chamar e encaixar o Pomodoro";
  const summon = async (): Promise<void> => {
    setError(null);
    if (!toggleStudyWidget()) { setError("Não foi possível abrir o Pomodoro."); return; }
    if (studyOwnsWidget) return;
    const attached = await desktop.dockPomodoroWidget(side).catch(() => false);
    if (!attached) setError("Mova o widget de estudo para abrir espaço ao lado.");
  };
  return (
    <div className="relative flex items-center gap-1">
      <select aria-label="Posição do Pomodoro" title="Posição do Pomodoro" value={side}
        className="max-w-24 rounded-md border bg-background px-1 py-1 text-xs text-muted-foreground"
        onChange={(event) => {
          const next = event.target.value as PomodoroDockSide;
          setSide(next);
          localStorage.setItem(dockPreference, next);
        }}>
        {Object.entries(dockSideLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <Button variant="ghost" size="icon-sm" aria-label={toggleLabel} title={toggleLabel} aria-pressed={studyOwnsWidget}
        onClick={() => void summon()}>
        <TimerIcon className="size-4" />
      </Button>
      {error && <p role="alert" className="absolute top-full right-0 z-10 mt-1 w-44 rounded-md border bg-popover p-2 text-xs text-popover-foreground">{error}</p>}
    </div>
  );
}
