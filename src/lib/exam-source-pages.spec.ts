import { describe, expect, it } from "vitest";
import { locateExamQuestionPages } from "./exam-source-pages";

describe("locateExamQuestionPages", () => {
  it("links by question ID to the physical page, including cover pages", () => {
    const pages = ["Capa", "Instruções", "Calcule a área\nda região, em centímetros quadrados."];
    expect(locateExamQuestionPages(pages, [
      { id: "question-91", numero: 91, enunciado: "Calcule a area da região em centímetros quadrados." },
    ])).toEqual({ "question-91": 3 });
  });

  it("uses an explicit unique question heading when the stem changed in review", () => {
    const pages = ["Capa", "QUESTÃO 091\nOriginal da prova", "QUESTÃO 092\nOutra questão"];
    expect(locateExamQuestionPages(pages, [
      { id: "question-91", numero: 91, enunciado: "Enunciado revisado e formatado." },
    ])).toEqual({ "question-91": 2 });
  });

  it("omits ambiguous matches and pages without readable text", () => {
    const stem = "Julgue a afirmativa sobre a legislação.";
    expect(locateExamQuestionPages([stem, stem, ""], [
      { id: "ambiguous", numero: 1, enunciado: stem },
      { id: "unreadable", numero: 2, enunciado: "Qual é a capital da Argentina?" },
    ])).toEqual({});
  });
});
