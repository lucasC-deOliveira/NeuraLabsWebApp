import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ExamOriginalButtons, ExamPdfSinglePage, ExamQuestionPageButton } from "./exam-original-view";
import type { LocalPdf } from "@/lib/pdf-reader";

vi.mock("@/components/pdf-page-view", () => ({
  PdfPageView: ({ page }: { page: number }) => <div>Rendered PDF page {page}</div>,
}));

class FakeExamPdf implements LocalPdf {
  pageCount = 8;
  readPageText = vi.fn<LocalPdf["readPageText"]>();
  getPage = vi.fn<LocalPdf["getPage"]>();
  close = vi.fn();
}

it("renders the linked physical page without document navigation or download", () => {
  render(<ExamPdfSinglePage book={new FakeExamPdf()} page={4} />);
  expect(screen.getByText("Rendered PDF page 4")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

it("reports an invalid source page without substituting a different page", () => {
  render(<ExamPdfSinglePage book={new FakeExamPdf()} page={12} />);
  expect(screen.getByRole("alert")).toHaveTextContent("A página vinculada não foi encontrada");
  expect(screen.queryByText(/Rendered PDF page/)).not.toBeInTheDocument();
});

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
