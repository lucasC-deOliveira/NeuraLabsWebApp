import { XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PomodoroControls, type PomodoroControlProps } from "./PomodoroControls";
import { CYCLE_LABELS, type PomodoroTick } from "./pomodoro";
import { clockStyles, PomodoroClock, type PomodoroClockStyle } from "./PomodoroClock";

const CLOCK_STYLE_KEY = "neuralabs.pomodoro.clock-style";

function savedClockStyle(): PomodoroClockStyle {
  const saved = localStorage.getItem(CLOCK_STYLE_KEY);
  return saved === "analog" || saved === "progress" ? saved : "digital";
}

/** Shows the existing Pomodoro timer in a compact, draggable Electron window. */
export function PomodoroWidget({ cycle, secondsLeft, close, ...controls }: PomodoroTick & PomodoroControlProps & { close?: () => void }) {
  const [clockStyle, setClockStyle] = useState(savedClockStyle);
  return (
    <section aria-label="Widget do Pomodoro" className="flex h-dvh min-w-0 flex-col overflow-hidden bg-background text-foreground">
      <header className="flex shrink-0 items-center justify-between border-b bg-card px-3 py-1.5 [-webkit-app-region:drag]">
        <h2 className="text-sm font-medium">Pomodoro</h2>
        {close && (
          <Button variant="ghost" size="icon-sm" aria-label="Fechar widget do Pomodoro" onClick={close} className="[-webkit-app-region:no-drag]">
            <XIcon className="size-4" />
          </Button>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 px-3 py-2">
        <span className="text-xs font-medium tracking-wide text-muted-foreground">{CYCLE_LABELS[cycle]}</span>
        <PomodoroClock cycle={cycle} secondsLeft={secondsLeft} style={clockStyle} />
        <div className="flex items-center gap-1">
          <PomodoroControls {...controls} />
          <select aria-label="Estilo do relógio" title="Estilo do relógio" value={clockStyle}
            className="min-w-0 max-w-28 rounded-md border bg-background px-1.5 py-1 text-xs text-muted-foreground"
            onChange={(event) => {
              const next = event.target.value as PomodoroClockStyle;
              setClockStyle(next);
              localStorage.setItem(CLOCK_STYLE_KEY, next);
            }}>
            {Object.entries(clockStyles).map(([style, label]) => <option key={style} value={style}>{label}</option>)}
          </select>
        </div>
      </div>
    </section>
  );
}
