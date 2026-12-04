import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { BookReviewPanes } from "./BookReviewPanes";

vi.mock("./SyncedBookTranscription", () => ({
  SyncedBookTranscription: ({ page }: { page: number }) => <p>Transcript {page}</p>,
}));
vi.mock("./SyncedBookGraph", () => ({
  SyncedBookGraph: ({ page }: { page: number }) => <p>Graph preview {page}</p>,
}));
vi.mock("./FullBookGraphPane", () => ({
  FullBookGraphPane: ({ page }: { page: number }) => <p>Graph editor {page}</p>,
}));

it("keeps the source panes synchronized in the full graph layout", () => {
  const { rerender } = render(<BookReviewPanes book="book.pdf" page={3} pdf={<p>PDF 3</p>} />);
  fireEvent.click(screen.getByRole("button", { name: "Grafo completo" }));
  expect(screen.getByText("Graph editor 3")).toBeInTheDocument();
  rerender(<BookReviewPanes book="book.pdf" page={4} pdf={<p>PDF 4</p>} />);
  expect(screen.getByText("PDF 4")).toBeInTheDocument();
  expect(screen.getByText("Transcript 4")).toBeInTheDocument();
  expect(screen.getByText("Graph editor 4")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Voltar à prévia" }));
  expect(screen.getByText("Graph preview 4")).toBeInTheDocument();
});

it.each(["PDF original", "Transcrição", "Grafo"])("expands %s and restores the three panels", (title) => {
  render(<BookReviewPanes book="book.pdf" page={3} pdf={<p>PDF 3</p>} />);
  fireEvent.click(screen.getByRole("button", { name: `Expandir ${title}` }));
  expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(1);
  expect(screen.getByRole("heading", { name: title })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Voltar à leitura lado a lado" }));
  expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(3);
});
