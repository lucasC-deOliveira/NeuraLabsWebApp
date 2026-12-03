import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { VaultNodeMedia } from "./vault-bridge";

const media = require("../../electron/vault-node-media.js") as {
  addNodeMedia(vault: string, id: string, paths: string[]): Promise<VaultNodeMedia[]>;
  listNodeMedia(vault: string, id: string): Promise<VaultNodeMedia[]>;
  serveNodeMedia(vault: string, request: Request): Promise<Response>;
};

it("publishes a Markdown index and streams video ranges without changing the originals", async () => {
  const vault = await mkdtemp(join(tmpdir(), "neuralabs-node-media-"));
  try {
    const image = join(vault, "diagrama.png");
    const video = join(vault, "exemplo.mp4");
    await writeFile(image, "image bytes");
    await writeFile(video, "0123456789");
    const files = await media.addNodeMedia(vault, "node-1", [image, video]);
    const entry = files.find(({ kind }) => kind === "video")!;
    const index = await readFile(join(vault, "Resources", "Anexos", "node-1", "Anexos.md"), "utf8");
    expect(index).toContain("[[node-1|Abrir nó]]");
    expect(index).toContain(entry.name);
    expect(await media.listNodeMedia(vault, "node-1")).toEqual(files);
    expect(await media.listNodeMedia(vault, "another-node")).toEqual([]);

    const response = await media.serveNodeMedia(vault, new Request(entry.url, { headers: { Range: "bytes=3-5" } }));
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Range")).toBe("bytes 3-5/10");
    expect(await response.text()).toBe("345");
    const escaped = await media.serveNodeMedia(vault, new Request("neuralabs-media://vault/node-1/%2e%2e%2fexemplo.mp4"));
    expect(escaped.status).toBe(404);
    const invalid = await media.serveNodeMedia(vault, new Request(entry.url, { headers: { Range: "bytes=30-" } }));
    expect(invalid.status).toBe(416);
    expect(await readFile(video, "utf8")).toBe("0123456789");
  } finally {
    await rm(vault, { recursive: true, force: true });
  }
});
