import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useBookGraphView } from "./useBookGraphView";

const fakeBridge = vi.hoisted(() => ({
  readFile: vi.fn(),
  onChanged: vi.fn(),
}));

vi.mock("@/lib/vault-bridge", () => ({ isDesktop: () => true, desktop: { vault: fakeBridge } }));
vi.mock("@/lib/vault-graph-manifest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/vault-graph-manifest")>()),
  existingVaultGraphDirectory: async () => "/vault/book-example",
}));

it("refreshes the page filter when the open book graph changes on disk", async () => {
  let notify = (_event: { watchId: string }): void => undefined;
  const unsubscribe = vi.fn();
  fakeBridge.onChanged.mockImplementation((callback: typeof notify) => {
    notify = callback;
    return unsubscribe;
  });
  const makeManifest = (coverage: number[], nodes: Record<string, number[]>): string => JSON.stringify({
    version: 1, id: "book-example", name: "Book", bookIndex: { coverage, nodes, imported: [], edges: {} },
  });
  fakeBridge.readFile.mockResolvedValue(makeManifest([1], { old: [1] }));
  const { result, unmount } = renderHook(() => useBookGraphView("book-example", "2"));
  await waitFor(() => expect(result.current.index?.coverage).toEqual([1]));
  fakeBridge.readFile.mockResolvedValue(makeManifest([1, 2], { old: [1], added: [2] }));
  act(() => notify({ watchId: "graph-book-example-watch" }));
  await waitFor(() => expect(result.current.filter?.nodes.has("added")).toBe(true));
  unmount();
  expect(unsubscribe).toHaveBeenCalled();
});
