import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { desktop, type VaultNodeMedia } from "@/lib/vault-bridge";
import { NodeMediaPanel } from "./NodeMediaPanel";

vi.mock("@/lib/vault-bridge", () => ({
  desktop: { vault: { listNodeMedia: vi.fn(), addNodeMedia: vi.fn() } },
}));

class FakeVaultNodeMedia {
  readonly image: VaultNodeMedia = { name: "diagrama.png", url: "neuralabs-media://vault/node-1/diagrama.png", kind: "image" };
  async list(): Promise<VaultNodeMedia[]> { return []; }
  async add(): Promise<VaultNodeMedia[]> { return [this.image]; }
}

it("attaches media to the selected node and opens the image in its properties", async () => {
  const fake = new FakeVaultNodeMedia();
  vi.mocked(desktop.vault.listNodeMedia).mockImplementation(() => fake.list());
  vi.mocked(desktop.vault.addNodeMedia).mockImplementation(() => fake.add());
  const user = userEvent.setup();
  render(<NodeMediaPanel nodeId="node-1" />);
  await user.click(screen.getByRole("button", { name: "Anexar" }));
  await user.click(await screen.findByRole("button", { name: "diagrama.png" }));
  expect(desktop.vault.addNodeMedia).toHaveBeenCalledWith("node-1");
  expect(screen.getByRole("img", { name: "diagrama.png" })).toHaveAttribute("src", fake.image.url);
});
