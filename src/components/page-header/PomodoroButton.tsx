"use client";

import { Button } from "@/components/ui/button";
import { useState } from "react";
import { AppWindowIcon, CherryIcon } from "lucide-react";
import { isDesktop } from "@/lib/vault-bridge";
import { usePomodoro } from "./PomodoroProvider";
import { PomodoroControls } from "./PomodoroControls";
import { CYCLE_LABELS, formatTime } from "./pomodoro";

// O "tomate" do disrupt: um clique abre o timer. Só a UI mora aqui — o tempo corre
// no PomodoroProvider, acima do header, para sobreviver à navegação.
export function PomodoroButton() {
  const { cycle, secondsLeft, open, toggleOpen, widgetOpen, toggleWidget, studyOwnsWidget, running, toggleRunning, reset, skipCycle } = usePomodoro();
  const [widgetError, setWidgetError] = useState(false);
  const widgetLabel = widgetOpen ? "Fechar widget do Pomodoro" : "Abrir Pomodoro como widget";

  return (
    <div className="flex items-center gap-2">
      {open && (
        <div className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-background/60 px-2 py-1">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {CYCLE_LABELS[cycle]}
          </span>
          <span className="font-mono text-sm font-semibold tabular-nums text-primary">
            {formatTime(secondsLeft)}
          </span>
          <PomodoroControls running={running} toggleRunning={toggleRunning} reset={reset} skipCycle={skipCycle} compact />
          {isDesktop() && !studyOwnsWidget && (
            <Button variant="ghost" size="sm" className="size-6 p-0 text-muted-foreground" aria-label={widgetLabel}
              title={widgetLabel} aria-pressed={widgetOpen} onClick={() => setWidgetError(!toggleWidget())}>
              <AppWindowIcon className="size-3.5" />
            </Button>
          )}
          {widgetError && <span role="alert" className="text-xs text-destructive">Não foi possível abrir o widget.</span>}
        </div>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="size-8 p-0 text-primary"
        title={open ? "Esconder o pomodoro" : "Mostrar o pomodoro"}
        onClick={toggleOpen}
      >
        <CherryIcon className="size-5" />
      </Button>
    </div>
  );
}
