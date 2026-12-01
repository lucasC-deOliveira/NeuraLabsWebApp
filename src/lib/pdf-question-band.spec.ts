import { expect, it } from "vitest";
import { questionBand } from "./pdf-question-band";

const headings = [
  { number: 16, left: 30, baseline: 50, height: 10 },
  { number: 17, left: 30, baseline: 150, height: 10 },
  { number: 18, left: 30, baseline: 410, height: 10 },
];

it("uses both headings to include the source region between consecutive questions", () => {
  expect(questionBand(headings, 17)).toEqual({ top: 137, bottom: 397 });
});

it("falls back to the full page if the question could continue onto another page", () => {
  expect(questionBand(headings, 18)).toBeNull();
});

it("falls back to the full page for mixed columns and duplicate headings", () => {
  expect(questionBand([...headings, { number: 19, left: 330, baseline: 500, height: 10 }], 17)).toBeNull();
  expect(questionBand([headings[1], ...headings], 17)).toBeNull();
});
