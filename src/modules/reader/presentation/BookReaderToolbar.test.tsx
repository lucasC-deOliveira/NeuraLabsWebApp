import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BookReaderToolbar } from "./BookReaderToolbar";

const view = {
  page: 3, pageCount: 12, scale: 1, hasSelection: false, showTools: false, assistant: null,
  onMode: vi.fn(), onPage: vi.fn(), onScale: vi.fn(), onCopy: vi.fn(), onTools: vi.fn(),
};

describe("BookReaderToolbar", () => {
  it("offers the synchronized comparison and keeps navigation available", () => {
    render(<BookReaderToolbar {...view} mode="pdf" />);
    fireEvent.click(screen.getByRole("button", { name: "Lado a lado" }));
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    expect(view.onMode).toHaveBeenCalledWith("compare");
    expect(view.onPage).toHaveBeenCalledWith(4);
    expect(screen.getByRole("button", { name: "Copiar citação" })).toBeDisabled();
  });

  it("hides PDF controls while showing the transcription and graph library", () => {
    render(<BookReaderToolbar {...view} mode="transcriptions" />);
    expect(screen.queryByLabelText("Página do PDF")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Transcrições e grafos" })).toHaveAttribute("aria-pressed", "true");
  });
});
