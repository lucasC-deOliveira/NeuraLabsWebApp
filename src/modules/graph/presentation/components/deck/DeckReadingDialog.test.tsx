import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { Dialog, DialogTitle } from "@/components/ui/dialog";
import { DeckReadingDialog } from "./DeckReadingDialog";

it("scales the dialog and its card content together and restores the original size", async () => {
  const user = userEvent.setup();
  render(
    <Dialog open>
      <DeckReadingDialog header={<DialogTitle>Deck study</DialogTitle>}>
        <p>Current question</p>
      </DeckReadingDialog>
    </Dialog>,
  );
  const size = screen.getByLabelText("Tamanho da leitura");
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveAccessibleName("Deck study");
  const cardContent = screen.getByText("Current question").parentElement;

  await user.selectOptions(size, "150");
  expect(dialog.style.maxWidth).toContain("48rem");
  expect(cardContent?.style.zoom).toBe("1.5");
  expect(screen.getByText("Current question")).toBeInTheDocument();

  await user.selectOptions(size, "100");
  expect(dialog.style.maxWidth).toContain("32rem");
  expect(cardContent?.style.zoom).toBe("1");
});

it("groups the widget action with the reading size control", () => {
  render(
    <Dialog open>
      <DeckReadingDialog header={<DialogTitle>Deck study</DialogTitle>}
        readingAction={<button type="button">Abrir como widget</button>}>
        <p>Current question</p>
      </DeckReadingDialog>
    </Dialog>,
  );

  const size = screen.getByLabelText("Tamanho da leitura");
  const widget = screen.getByRole("button", { name: "Abrir como widget" });
  expect(widget.parentElement).toContainElement(size);
});

it.each([
  { edge: "right", x: 625, y: 300, height: "" },
  { edge: "top", x: 500, y: 175, height: "250px" },
  { edge: "bottom", x: 500, y: 425, height: "250px" },
  { edge: "topRight", x: 625, y: 175, height: "250px" },
  { edge: "topLeft", x: 375, y: 175, height: "250px" },
  { edge: "bottomLeft", x: 375, y: 425, height: "250px" },
  { edge: "corner", x: 625, y: 425, height: "250px" },
])("resizes the modal and text when dragging $edge", ({ edge, x, y, height }) => {
  render(
    <Dialog open>
      <DeckReadingDialog header={<DialogTitle>Deck study</DialogTitle>}>
        <p>Current question</p>
      </DeckReadingDialog>
    </Dialog>,
  );
  const dialog = screen.getByRole("dialog");
  const handle = dialog.querySelector(`[data-resize-edge="${edge}"]`)!;
  fireEvent(handle, new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 500, clientY: 300 }));
  fireEvent(handle, new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }));
  fireEvent(handle, new MouseEvent("pointerup", { bubbles: true, clientX: x, clientY: y }));
  expect(dialog.style.maxWidth).toContain("48rem");
  expect(dialog.style.height).toBe(height);
  expect(dialog.style.maxHeight).toContain("calc(100dvh - 2rem)");
  expect(screen.getByText("Current question").parentElement?.style.zoom).toBe("1.5");
  expect(screen.getByText("Current question").parentElement?.parentElement)
    .toHaveClass("overscroll-y-contain", "[scrollbar-width:none]");
});
