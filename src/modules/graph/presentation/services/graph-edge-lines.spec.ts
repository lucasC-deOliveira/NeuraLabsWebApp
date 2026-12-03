import { expect, it, vi } from "vitest";
import { drawGraphEdgeLines, edgeOverlapsViewport } from "./graph-edge-lines";

it("keeps connections with endpoints outside the viewport", () => {
  const bounds = { left: 0, top: 0, right: 100, bottom: 100 };
  const outside = { x: -300, y: 50 };
  expect(edgeOverlapsViewport(outside, { x: 50, y: 50 }, bounds)).toBe(true);
  expect(edgeOverlapsViewport(outside, { x: 300, y: 50 }, bounds)).toBe(true);
  expect(edgeOverlapsViewport(outside, { x: -200, y: 50 }, bounds)).toBe(false);
  expect(edgeOverlapsViewport(outside, undefined, bounds)).toBe(false);
});

class FakeLineCanvas {
  strokeStyle = "";
  globalAlpha = 1;
  lineWidth = 1;
  save = vi.fn();
  restore = vi.fn();
  beginPath = vi.fn();
  moveTo = vi.fn();
  lineTo = vi.fn();
  stroke = vi.fn();
}

it("draws every visible edge beyond the curve budget at overview zoom", () => {
  const canvas = new FakeLineCanvas();
  const positions = new Map([["a", { x: 0, y: 0 }], ["b", { x: 2, y: 3 }]]);
  const edges = Array.from({ length: 801 }, () => ({ source: "a", target: "b", type: "HERDA" }));
  edges.push({ source: "a", target: "missing", type: "HERDA" });

  drawGraphEdgeLines(canvas, edges, positions, () => "red", 0.15);

  expect(canvas.lineTo).toHaveBeenCalledTimes(801);
  expect(canvas.stroke).toHaveBeenCalledTimes(1);
  expect(canvas.restore).toHaveBeenCalledOnce();
});
