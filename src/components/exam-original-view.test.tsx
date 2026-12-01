import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ExamOriginalButtons, ExamQuestionPageButton } from "./exam-original-view";

it("opens the optional answer key and routes a question to its physical exam page", () => {
  const open = vi.fn();
  render(
    <>
      <ExamOriginalButtons index={{ exam: "prova.pdf", answerKey: "gabarito.pdf", questionPages: { q1: 4 } }} onOpen={open} />
      <ExamQuestionPageButton page={4} onOpen={open} />
      <ExamQuestionPageButton onOpen={open} />
    </>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Abrir prova original" }));
  fireEvent.click(screen.getByRole("button", { name: "Abrir gabarito original" }));
  fireEvent.click(screen.getByRole("button", { name: "Ver página 4 da prova" }));
  expect(open.mock.calls).toEqual([[{ kind: "exam" }], [{ kind: "answerKey" }], [{ kind: "exam", page: 4 }]]);
  expect(screen.getAllByRole("button")).toHaveLength(3);
});
