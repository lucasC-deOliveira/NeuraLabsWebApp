const fs = require("node:fs/promises");
const { createReadStream } = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { Readable } = require("node:stream");
const { replaceVaultFile } = require("./vault-study-store");

const SCHEME = "neuralabs-media";
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  avif: "image/avif", mp4: "video/mp4", webm: "video/webm", m4v: "video/mp4" };
const extensions = Object.keys(MIME);
const idPattern = /^[a-z\d_-]{1,128}$/i;

function mime(name) {
  const extension = path.extname(name).slice(1).toLowerCase();
  return Object.hasOwn(MIME, extension) ? MIME[extension] : null;
}

async function mediaDirectory(vault, id, create = false) {
  if (!vault || typeof id !== "string" || !idPattern.test(id)) throw new Error("Expected a configured vault and a valid node ID.");
  let directory = await fs.realpath(vault);
  for (const part of ["Resources", "Anexos", id]) {
    directory = path.join(directory, part);
    if (create) await fs.mkdir(directory).catch((error) => { if (error.code !== "EEXIST") throw error; });
    if (!(await fs.lstat(directory)).isDirectory()) throw new Error("Expected a regular media directory.");
  }
  return directory;
}

async function mediaEntries(directory) {
  return (await fs.readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && mime(entry.name))
    .map(({ name }) => name).sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Lists playable files linked to one stable node ID. */
async function listNodeMedia(vault, id) {
  if (!vault) return [];
  try {
    const names = await mediaEntries(await mediaDirectory(vault, id));
    return names.map((name) => ({
      name, kind: mime(name).startsWith("image/") ? "image" : "video",
      url: `${SCHEME}://vault/${id}/${encodeURIComponent(name)}`,
    }));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function markdownIndex(id, files) {
  const links = files.map((name) => `- [${name.replace(/[\[\]]/g, "")}](./${encodeURIComponent(name).replace(/[()]/g, (char) => "%"+char.charCodeAt(0).toString(16))})`);
  return `# Anexos\n\n[[${id}|Abrir nó]]\n\n${links.join("\n")}\n`;
}

/** Publishes complete copies of native file selections, then updates the local Markdown index. */
async function addNodeMedia(vault, id, sources) {
  const directory = await mediaDirectory(vault, id, true);
  for (const source of sources) {
    const name = path.basename(source).replace(/[^\p{L}\p{N} ._-]/gu, "_");
    if (!mime(name) || !(await fs.stat(source)).isFile()) throw new Error("Expected a supported image or video file.");
    const token = randomUUID();
    const extension = path.extname(name);
    const target = path.join(directory, `${token.slice(0, 8)}-${path.basename(name, extension).slice(0, 100)}${extension}`);
    const temporary = path.join(directory, `.${token}.part`);
    try {
      await fs.copyFile(source, temporary);
      await fs.rename(temporary, target);
    } finally {
      await fs.unlink(temporary).catch((error) => { if (error.code !== "ENOENT") throw error; });
    }
  }
  const index = path.join(directory, "Anexos.md");
  if (await fs.lstat(index).then((stat) => !stat.isFile(), (error) => {
    if (error.code !== "ENOENT") throw error;
    return false;
  })) throw new Error("Expected a regular attachment index.");
  replaceVaultFile(index, markdownIndex(id, await mediaEntries(directory)));
  return listNodeMedia(vault, id);
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (!match || (!match[1] && !match[2]) || size === 0) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(start) && start <= end && start < size ? { start, end } : null;
}

/** Streams an attachment and supports the byte ranges used by native video controls. */
async function serveNodeMedia(vault, request) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
  try {
    const url = new URL(request.url);
    const [, id, encodedName, extra] = url.pathname.split("/");
    const name = decodeURIComponent(encodedName ?? "");
    if (url.hostname !== "vault" || extra !== undefined || !name || /[/\\:\0]/u.test(name) || !mime(name)) {
      return new Response(null, { status: 404 });
    }
    const file = path.join(await mediaDirectory(vault, id), name);
    const stat = await fs.lstat(file);
    if (!stat.isFile()) return new Response(null, { status: 404 });
    return streamMedia(file, stat.size, mime(name), request);
  } catch {
    return new Response(null, { status: 404 });
  }
}

function streamMedia(file, size, type, request) {
  const requested = request.headers.get("Range");
  const range = byteRange(requested, size);
  if (requested && !range) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": String(range ? range.end - range.start + 1 : size) };
  if (range) headers["Content-Range"] = `bytes ${range.start}-${range.end}/${size}`;
  const body = request.method === "HEAD" || !size ? null : Readable.toWeb(createReadStream(file, range ?? undefined));
  return new Response(body, { status: range ? 206 : 200, headers });
}

module.exports = { SCHEME, extensions, listNodeMedia, addNodeMedia, serveNodeMedia };
