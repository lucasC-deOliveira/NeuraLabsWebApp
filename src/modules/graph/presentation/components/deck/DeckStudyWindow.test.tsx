import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { DialogTitle } from "@/components/ui/dialog";
import { type StudyWidgetHost, openStudyWidget } from "@/lib/study-widget-host";
import { DeckStudyWindow } from "./DeckStudyWindow";

vi.mock("@/lib/vault-bridge", () => ({ isDesktop: () => true }));
vi.mock("@/lib/study-widget-host", () => ({ openStudyWidget: vi.fn() }));

class FakeStudyWidgetHost implements StudyWidgetHost {
  target = document.createElement("div");
  dispose = vi.fn(() => this.target.remove());
}

function StudyWindowExample() {
  const [revealed, setRevealed] = useState(false);
  return (
    <DeckStudyWindow open onOpenChange={() => undefined}
      header={(floating, action) => floating ? <h2>Deck study</h2> : <><DialogTitle>Deck study</DialogTitle>{action}</>}>
      {revealed ? <p>Current answer</p> : <button onClick={() => setRevealed(true)}>Reveal answer</button>}
    </DeckStudyWindow>
  );
}

it("moves the current answer to the widget and restores it to the modal", async () => {
  const user = userEvent.setup();
  const widget = new FakeStudyWidgetHost();
  document.body.append(widget.target);
  vi.mocked(openStudyWidget).mockReturnValue(widget);
  render(<StudyWindowExample />);
  await user.click(screen.getByRole("button", { name: "Reveal answer" }));
  await user.click(screen.getByRole("button", { name: "Abrir como widget" }));
  expect(within(widget.target).getByText("Current answer")).toBeInTheDocument();
  await user.click(within(widget.target).getByRole("button", { name: "Fechar widget" }));
  expect(widget.dispose).toHaveBeenCalledOnce();
  expect(await screen.findByText("Current answer")).toBeInTheDocument();
});
