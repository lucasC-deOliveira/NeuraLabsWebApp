import { EventEmitter } from "node:events";
import { afterEach, expect, it, vi } from "vitest";

interface WidgetBounds { x: number; y: number; width: number; height: number }
const { createWidgetDocking, findWidgetDock } = require("../../electron/widget-docking.js") as {
  createWidgetDocking(area: (bounds: WidgetBounds) => WidgetBounds): {
    trackStudy(window: FakeDockWindow): void;
    trackTimer(window: FakeDockWindow): void;
    requestDock(side?: "bottom" | "top" | "left" | "right"): boolean;
  };
  findWidgetDock(study: WidgetBounds, timer: WidgetBounds, area: WidgetBounds): { x: number; y: number; side: string } | null;
};

class FakeDockWindow extends EventEmitter {
  close = vi.fn(() => this.emit("closed"));
  constructor(private bounds: WidgetBounds) { super(); }
  getBounds(): WidgetBounds { return this.bounds; }
  setBounds(bounds: WidgetBounds): void {
    this.bounds = bounds;
    this.emit("move");
  }
  setPosition(x: number, y: number): void {
    this.bounds = { ...this.bounds, x, y };
    this.emit("move");
  }
}

const workArea = { x: 0, y: 0, width: 1920, height: 1080 };
const studyBounds = { x: 350, y: 150, width: 520, height: 620 };
const timerBounds = { x: 100, y: 100, width: 300, height: 205 };

afterEach(() => vi.useRealTimers());

it("places the Pomodoro on the left when the monitor has no room on the right", () => {
  expect(findWidgetDock({ ...studyBounds, x: 1370, y: 300 }, timerBounds, workArea)).toEqual({ x: 1070, y: 300, side: "left" });
});

it("prefers docking below the study window when there is space", () => {
  expect(findWidgetDock(studyBounds, timerBounds, workArea)).toEqual({ x: 350, y: 770, side: "bottom" });
});

it("moves the study widget up to fit the timer below it when summoned", () => {
  vi.useFakeTimers();
  const docking = createWidgetDocking(() => workArea);
  const study = new FakeDockWindow({ ...studyBounds, y: 300 });
  const timer = new FakeDockWindow(timerBounds);
  docking.trackStudy(study);
  docking.trackTimer(timer);
  expect(docking.requestDock()).toBe(true);
  expect(study.getBounds().y).toBe(255);
  expect(timer.getBounds()).toMatchObject({ x: 350, y: 875, width: 520 });
});

it("honors the selected side and keeps the timer width in sync after resize", () => {
  vi.useFakeTimers();
  const docking = createWidgetDocking(() => workArea);
  const study = new FakeDockWindow(studyBounds);
  const timer = new FakeDockWindow(timerBounds);
  docking.trackStudy(study);
  docking.trackTimer(timer);
  expect(docking.requestDock("right")).toBe(true);
  expect(timer.getBounds()).toMatchObject({ x: 870, y: 150, width: 520 });
  study.setBounds({ ...studyBounds, width: 600 });
  expect(timer.getBounds()).toMatchObject({ x: 950, y: 150, width: 600 });
});

it.each(["study", "timer"] as const)("closes both docked windows when closing the %s", (source) => {
  vi.useFakeTimers();
  const docking = createWidgetDocking(() => workArea);
  const study = new FakeDockWindow(studyBounds);
  const timer = new FakeDockWindow(timerBounds);
  docking.trackStudy(study);
  docking.trackTimer(timer);
  timer.setPosition(350, 770);
  vi.advanceTimersByTime(120);
  (source === "study" ? study : timer).close();
  expect(study.close).toHaveBeenCalledOnce();
  expect(timer.close).toHaveBeenCalledOnce();
});

it("leaves an independently opened Pomodoro open after manual detach", () => {
  vi.useFakeTimers();
  const docking = createWidgetDocking(() => workArea);
  const study = new FakeDockWindow(studyBounds);
  const timer = new FakeDockWindow(timerBounds);
  docking.trackStudy(study);
  docking.trackTimer(timer);
  timer.setPosition(350, 770);
  vi.advanceTimersByTime(120);
  timer.setPosition(1200, 350);
  vi.advanceTimersByTime(120);
  study.close();
  expect(timer.close).not.toHaveBeenCalled();
});

it("closes only the summoned timer when toggling it, but closes it with study even after dragging it away", () => {
  vi.useFakeTimers();
  const docking = createWidgetDocking(() => workArea);
  const study = new FakeDockWindow(studyBounds);
  const timer = new FakeDockWindow(timerBounds);
  docking.trackStudy(study);
  docking.trackTimer(timer);
  docking.requestDock();
  timer.close();
  expect(study.close).not.toHaveBeenCalled();

  const reopened = new FakeDockWindow(timerBounds);
  docking.trackTimer(reopened);
  docking.requestDock();
  reopened.setPosition(1200, 350);
  vi.advanceTimersByTime(120);
  study.close();
  expect(reopened.close).toHaveBeenCalledOnce();
});

it("handles a summon before the timer is registered and follows the study window until dragged away", () => {
  vi.useFakeTimers();
  const docking = createWidgetDocking(() => workArea);
  const study = new FakeDockWindow(studyBounds);
  const timer = new FakeDockWindow(timerBounds);
  docking.trackStudy(study);
  expect(docking.requestDock()).toBe(true);
  docking.trackTimer(timer);
  expect(timer.getBounds()).toMatchObject({ x: 350, y: 770 });
  study.setPosition(400, 200);
  expect(timer.getBounds()).toMatchObject({ x: 400, y: 820 });
  timer.setPosition(1220, 330);
  vi.advanceTimersByTime(120);
  study.setPosition(450, 250);
  expect(timer.getBounds()).toMatchObject({ x: 1220, y: 330 });
  timer.setPosition(957, 257);
  vi.advanceTimersByTime(120);
  expect(timer.getBounds()).toMatchObject({ x: 970, y: 250 });
});
