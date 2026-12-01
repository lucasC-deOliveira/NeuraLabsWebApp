import { waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { openStudyWidget } from "./study-widget-host";

class FakeStudyPopup extends EventTarget {
  document = window.document.implementation.createHTMLDocument();
  closed = false;
  focus(): void {}
  close(): void { this.closed = true; }
}

it("copies the active color palette and neon mode and follows later theme changes", async () => {
  const popup = new FakeStudyPopup();
  const open = vi.spyOn(window, "open").mockReturnValue(popup as unknown as Window);
  const root = document.documentElement;
  const originalPalette = root.getAttribute("data-color-theme");
  const originalNeon = root.getAttribute("data-neon");
  root.setAttribute("data-color-theme", "classic-gx");
  root.setAttribute("data-neon", "true");
  const widget = openStudyWidget(window, () => undefined);
  const widgetRoot = popup.document.documentElement;
  try {
    expect(widgetRoot.getAttribute("data-color-theme")).toBe("classic-gx");
    expect(widgetRoot.getAttribute("data-neon")).toBe("true");
    root.setAttribute("data-color-theme", "cyberpunk");
    root.removeAttribute("data-neon");
    await waitFor(() => expect(widgetRoot.getAttribute("data-color-theme")).toBe("cyberpunk"));
    expect(widgetRoot.hasAttribute("data-neon")).toBe(false);
  } finally {
    widget?.dispose();
    open.mockRestore();
    root.removeAttribute("data-color-theme");
    root.removeAttribute("data-neon");
    if (originalPalette !== null) root.setAttribute("data-color-theme", originalPalette);
    if (originalNeon !== null) root.setAttribute("data-neon", originalNeon);
  }
});
