import { Button } from "@/components/ui/button";
import { PauseIcon, PlayIcon, RotateCcwIcon, SkipForwardIcon } from "lucide-react";

export interface PomodoroControlProps {
  running: boolean;
  toggleRunning: () => void;
  reset: () => void;
  skipCycle: () => void;
}

/** Renders the timer controls in the header or in the floating widget. */
export function PomodoroControls({ running, toggleRunning, reset, skipCycle, compact }: PomodoroControlProps & { compact?: boolean }) {
  const buttonSize = compact ? "size-6 p-0" : "size-9 p-0";
  const iconSize = compact ? "size-3" : "size-4";
  const toggleLabel = running ? "Pausar" : "Iniciar";
  return (
    <>
      <Button variant="ghost" size="sm" className={buttonSize} aria-label={toggleLabel} title={toggleLabel} onClick={toggleRunning}>
        {running ? <PauseIcon className={iconSize} /> : <PlayIcon className={iconSize} />}
      </Button>
      <Button variant="ghost" size="sm" className={buttonSize} aria-label="Reiniciar" title="Reiniciar" onClick={reset}>
        <RotateCcwIcon className={iconSize} />
      </Button>
      <Button variant="ghost" size="sm" className={buttonSize} aria-label="Pular ciclo" title="Pular ciclo" onClick={skipCycle}>
        <SkipForwardIcon className={iconSize} />
      </Button>
    </>
  );
}
