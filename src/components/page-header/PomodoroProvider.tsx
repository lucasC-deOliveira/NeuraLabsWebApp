"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { openPomodoroWidget, type StudyWidgetHost } from "@/lib/study-widget-host";
import { cycleSeconds, tick, type PomodoroCycle } from "./pomodoro";
import { PomodoroWidget } from "./PomodoroWidget";

// O estado e o intervalo vivem AQUI, no topo do app, e não no header: o header é
// remontado a cada navegação, e um timer que zera ao trocar de página não serve
// para acompanhar uma sessão de estudo.

interface PomodoroState {
  cycle: PomodoroCycle;
  secondsLeft: number;
  running: boolean;
  open: boolean;
}

interface PomodoroContextValue extends PomodoroState {
  toggleOpen: () => void;
  toggleRunning: () => void;
  reset: () => void;
  skipCycle: () => void;
  widgetOpen: boolean;
  toggleWidget: () => boolean;
  studyOwnsWidget: boolean;
  toggleStudyWidget: () => boolean;
}

const INITIAL: PomodoroState = {
  cycle: "work",
  secondsLeft: cycleSeconds("work"),
  running: false,
  open: false,
};

const PomodoroContext = createContext<PomodoroContextValue>({
  ...INITIAL,
  toggleOpen: () => {},
  toggleRunning: () => {},
  reset: () => {},
  skipCycle: () => {},
  widgetOpen: false,
  toggleWidget: () => false,
  studyOwnsWidget: false,
  toggleStudyWidget: () => false,
});

export function usePomodoro() {
  return useContext(PomodoroContext);
}

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PomodoroState>(INITIAL);
  const [widget, setWidget] = useState<StudyWidgetHost | null>(null);
  const [studyOwnsWidget, setStudyOwnsWidget] = useState(false);
  const widgetHost = useRef<StudyWidgetHost | null>(null);
  const closeWidget = useCallback((): void => {
    widgetHost.current?.dispose();
    widgetHost.current = null;
    setWidget(null);
    setStudyOwnsWidget(false);
  }, []);
  const showWidget = useCallback((): boolean => {
    if (widgetHost.current) return true;
    const opened = openPomodoroWidget(window, closeWidget);
    if (!opened) return false;
    widgetHost.current = opened;
    setWidget(opened);
    return true;
  }, [closeWidget]);
  const toggleWidget = useCallback((): boolean => {
    if (!widgetHost.current) return showWidget();
    closeWidget();
    return true;
  }, [closeWidget, showWidget]);
  const toggleStudyWidget = useCallback((): boolean => {
    if (studyOwnsWidget) { closeWidget(); return true; }
    if (!showWidget()) return false;
    setStudyOwnsWidget(true);
    return true;
  }, [closeWidget, showWidget, studyOwnsWidget]);
  useEffect(() => (): void => { widgetHost.current?.dispose(); widgetHost.current = null; }, []);

  useEffect(() => {
    if (!state.running) return;
    let lastTick = Date.now();
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastTick) / 1000);
      if (elapsed < 1) return;
      lastTick += elapsed * 1000;
      setState((prev) => ({ ...prev, ...tick(prev, elapsed) }));
    }, 1000);
    return () => clearInterval(id);
  }, [state.running]);

  const toggleOpen = useCallback(() => {
    setState((prev) => ({ ...prev, open: !prev.open }));
  }, []);
  const toggleRunning = useCallback(() => {
    setState((prev) => ({ ...prev, running: !prev.running }));
  }, []);
  const reset = useCallback(() => {
    setState((prev) => ({ ...prev, running: false, secondsLeft: cycleSeconds(prev.cycle) }));
  }, []);
  const skipCycle = useCallback(() => {
    setState((prev) => {
      const cycle = prev.cycle === "work" ? "rest" : "work";
      return { ...prev, cycle, secondsLeft: cycleSeconds(cycle) };
    });
  }, []);

  return (
    <PomodoroContext.Provider value={{
      ...state, toggleOpen, toggleRunning, reset, skipCycle, widgetOpen: Boolean(widget), toggleWidget,
      studyOwnsWidget, toggleStudyWidget,
    }}>
      {children}
      {widget && createPortal(
        <PomodoroWidget {...state} close={studyOwnsWidget ? undefined : closeWidget}
          toggleRunning={toggleRunning} reset={reset} skipCycle={skipCycle} />,
        widget.target,
      )}
    </PomodoroContext.Provider>
  );
}
