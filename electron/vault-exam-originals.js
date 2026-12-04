const fs = require("node:fs/promises");
const path = require("node:path");
const { validateDirectoryChain } = require("./vault-paths");
const { maxFileMiB } = require("../contracts/exam-upload-limits.json");

const MAX_BYTES = maxFileMiB * 1024 ** 2;
const MAX_INDEX_BYTES = 1024 ** 2;
const EXTENSION = /\.(pdf|docx|txt)$/i;
const DOCUMENTS = { exam: "prova", answerKey: "gabarito" };

function examDirectory(vault, examId) {
  if (!vault || typeof examId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(examId)) {
    throw new Error("Expected a configured vault and a valid exam ID.");
  }
  const root = path.resolve(vault);
  const directory = path.join(root, "Resources", "provas", examId);
  validateDirectoryChain(root, directory);
  return directory;
}

function originalPath(directory, kind, name) {
  const extension = typeof name === "string" && EXTENSION.exec(name)?.[1];
  if (!Object.hasOwn(DOCUMENTS, kind) || !extension) {
    throw new Error("Expected an exam or answer key with a PDF, DOCX or TXT filename.");
  }
  return path.join(directory, `${DOCUMENTS[kind]}.${extension.toLowerCase()}`);
}

async function writeOriginal(directory, kind, file) {
  if (!(file.bytes instanceof Uint8Array) || file.bytes.length < 1 || file.bytes.length > MAX_BYTES) {
    throw new Error(`Invalid original size "${file.bytes?.length}". Expected 1 byte to ${maxFileMiB} MiB.`);
  }
  await fs.writeFile(originalPath(directory, kind, file.name), file.bytes, { flag: "wx" });
}

/** Publishes both originals together, e.g. saveExamOriginals(vault, examId, originals). */
async function saveExamOriginals(vault, examId, originals) {
  const destination = examDirectory(vault, examId);
  const parent = path.dirname(destination);
  await fs.mkdir(parent, { recursive: true });
  const pending = await fs.mkdtemp(path.join(parent, ".exam-"));
  try {
    await writeOriginal(pending, "exam", originals.exam);
    if (originals.answerKey) await writeOriginal(pending, "answerKey", originals.answerKey);
    const index = { exam: originals.exam.name, answerKey: originals.answerKey?.name ?? null,
      questionPages: originals.questionPages };
    await fs.writeFile(path.join(pending, ".sources.json"), JSON.stringify(index, null, 2), { flag: "wx" });
    await fs.rename(pending, destination);
  } finally {
    await fs.rm(pending, { recursive: true, force: true });
  }
}

async function readRegularFile(file, maxBytes) {
  const stats = await fs.lstat(file);
  if (!stats.isFile() || stats.size > maxBytes) throw new Error("Expected a regular exam file within the size limit.");
  return fs.readFile(file);
}

function persistedIndex(bytes) {
  const index = JSON.parse(bytes.toString("utf8"));
  if (!index || typeof index.exam !== "string" ||
      (index.answerKey !== null && typeof index.answerKey !== "string") ||
      !index.questionPages || typeof index.questionPages !== "object" || Array.isArray(index.questionPages)) {
    throw new Error("Expected exam and answer key filenames and a question page index.");
  }
  return index;
}

/** Finds original names and question page references, e.g. readExamIndex(vault, examId). */
async function readExamIndex(vault, examId) {
  const directory = examDirectory(vault, examId);
  try {
    const bytes = await readRegularFile(path.join(directory, ".sources.json"), MAX_INDEX_BYTES);
    return persistedIndex(bytes);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/** Discovers archived exam sources without opening the original files. */
async function listExamOriginalIndexes(vault) {
  if (!vault) return [];
  const parent = path.dirname(examDirectory(vault, "index"));
  const entries = await fs.readdir(parent, { withFileTypes: true }).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const folders = entries.filter((entry) => entry.isDirectory() && /^[a-zA-Z0-9_-]{1,128}$/.test(entry.name));
  const sources = [];
  for (const entry of folders) {
    const index = await readExamIndex(vault, entry.name).catch(() => null);
    if (index) sources.push({ examId: entry.name, ...index });
  }
  return sources;
}

/** Loads one original on demand, e.g. readExamOriginal(vault, examId, "exam"). */
async function readExamOriginal(vault, examId, kind) {
  const index = await readExamIndex(vault, examId);
  const name = index?.[kind];
  if (!name) return null;
  const file = originalPath(examDirectory(vault, examId), kind, name);
  return { name, bytes: new Uint8Array(await readRegularFile(file, MAX_BYTES)) };
}

/** Resolves a stored Word document for the desktop file handler, e.g. examWordPath(vault, examId, "exam"). */
async function examWordPath(vault, examId, kind) {
  const index = await readExamIndex(vault, examId);
  const name = index?.[kind];
  if (typeof name !== "string" || !/\.docx$/i.test(name)) return null;
  const file = originalPath(examDirectory(vault, examId), kind, name);
  const stats = await fs.lstat(file);
  if (!stats.isFile()) throw new Error("Expected a regular Word document.");
  return file;
}

module.exports = { saveExamOriginals, readExamIndex, readExamOriginal, examWordPath, listExamOriginalIndexes };
