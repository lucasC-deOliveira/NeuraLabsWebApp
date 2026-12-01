import { cycleSeconds, formatTime, type PomodoroTick } from "./pomodoro";

export const clockStyles = { digital: "Digital", analog: "Analógico", progress: "Anel de progresso" } as const;
export type PomodoroClockStyle = keyof typeof clockStyles;

/** Displays the same remaining time as digits, an analog dial or a progress ring. */
export function PomodoroClock({ cycle, secondsLeft, style }: PomodoroTick & { style: PomodoroClockStyle }) {
  const time = formatTime(secondsLeft);
  const progress = Math.min(1, Math.max(0, secondsLeft / cycleSeconds(cycle)));
  return (
    <div role="timer" className="flex h-16 items-center justify-center gap-3 font-mono font-semibold tabular-nums text-primary">
      {style === "analog" && <AnalogDial secondsLeft={secondsLeft} />}
      {style === "progress" ? (
        <div className="grid size-16 place-items-center rounded-full p-1"
          style={{ background: `conic-gradient(var(--primary) ${progress * 360}deg, var(--muted) 0deg)` }}>
          <span className="grid size-full place-items-center rounded-full bg-background text-sm">{time}</span>
        </div>
      ) : <span className={style === "digital" ? "text-4xl leading-none" : "text-2xl"}>{time}</span>}
    </div>
  );
}

function AnalogDial({ secondsLeft }: { secondsLeft: number }) {
  const minuteAngle = (secondsLeft / 60) * 6;
  const secondAngle = (secondsLeft % 60) * 6;
  return (
    <div aria-hidden="true" className="relative size-16 shrink-0 rounded-full border bg-card">
      <span className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[8px] text-muted-foreground">60</span>
      <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[8px] text-muted-foreground">15</span>
      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[8px] text-muted-foreground">30</span>
      <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[8px] text-muted-foreground">45</span>
      <span className="absolute bottom-1/2 left-1/2 h-3.5 w-0.5 origin-bottom rounded bg-primary" style={{ transform: `translateX(-50%) rotate(${minuteAngle}deg)` }} />
      <span className="absolute bottom-1/2 left-1/2 h-5 w-px origin-bottom bg-muted-foreground" style={{ transform: `translateX(-50%) rotate(${secondAngle}deg)` }} />
      <span className="absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-primary" />
    </div>
  );
}
