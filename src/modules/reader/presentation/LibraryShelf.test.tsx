import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LibraryShelf } from "./LibraryShelf";

vi.mock("@/lib/pdf-reader", () => ({ drawPdfCover: vi.fn(), openLocalPdf: vi.fn() }));

describe("LibraryShelf", () => {
  it("shows twelve books and opens a book on the next page", async () => {
    const files = Array.from({ length: 13 }, (_, index) => ({
      path: `books/book-${index + 1}.pdf`, name: `Book ${index + 1}.pdf`,
    }));
    const onOpen = vi.fn();
    render(<LibraryShelf files={files} onOpen={onOpen} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(12);
    expect(screen.queryByRole("button", { name: "Book 13" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Próxima" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Book 13" }));
    expect(onOpen).toHaveBeenCalledWith(files[12]);
  });

  it("opens the selected book by its vault path", async () => {
    const manual = { path: "Manuais/Manual_de_Redação.pdf", name: "Manual_de_Redação.pdf" };
    const onOpen = vi.fn();
    render(<LibraryShelf files={[manual]} onOpen={onOpen} />);

    await userEvent.click(screen.getByRole("button", { name: "Manual de Redação" }));

    expect(onOpen).toHaveBeenCalledWith(manual);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});
