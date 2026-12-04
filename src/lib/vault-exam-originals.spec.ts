import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { ArchivedExamIndex, ExamOriginalFile, ExamOriginalIndex, ExamOriginalKind, ExamOriginals } from "@contracts/exam-originals";

const store = require("../../electron/vault-exam-originals.js") as {
  saveExamOriginals(vault: string, id: string, originals: ExamOriginals): Promise<void>;
  readExamIndex(vault: string, id: string): Promise<ExamOriginalIndex | null>;
  listExamOriginalIndexes(vault: string): Promise<ArchivedExamIndex[]>;
  readExamOriginal(vault: string, id: string, kind: ExamOriginalKind): Promise<ExamOriginalFile | null>;
  examWordPath(vault: string, id: string, kind: ExamOriginalKind): Promise<string | null>;
};

it("archives both unmodified originals and reads a saved question page after reopening", async () => {
  const vault = await mkdtemp(join(tmpdir(), "neuralabs-exam-"));
  const exam = { name: "Caderno.PDF", bytes: Uint8Array.of(37, 80, 68, 70) };
  const answerKey = { name: "Respostas.docx", bytes: Uint8Array.of(80, 75) };
  try {
    await store.saveExamOriginals(vault, "exam-1", { exam, answerKey, questionPages: { "q-2": 3 } });
    expect(await store.readExamIndex(vault, "exam-1")).toEqual({
      exam: "Caderno.PDF", answerKey: "Respostas.docx", questionPages: { "q-2": 3 },
    });
    expect(await store.listExamOriginalIndexes(vault)).toEqual([
      { examId: "exam-1", exam: "Caderno.PDF", answerKey: "Respostas.docx", questionPages: { "q-2": 3 } },
    ]);
    expect(await store.readExamOriginal(vault, "exam-1", "answerKey")).toEqual(answerKey);
    expect(await store.examWordPath(vault, "exam-1", "answerKey")).toBe(join(vault, "Resources", "provas", "exam-1", "gabarito.docx"));
    expect(await store.examWordPath(vault, "exam-1", "exam")).toBeNull();
    expect(await readFile(join(vault, "Resources", "provas", "exam-1", "prova.pdf"))).toEqual(Buffer.from(exam.bytes));
    expect(await store.readExamIndex(vault, "missing")).toBeNull();
    await expect(store.readExamIndex(vault, "../outside")).rejects.toThrow("valid exam ID");
  } finally {
    await rm(vault, { recursive: true, force: true });
  }
});

it("does not publish an archive if either original cannot be written", async () => {
  const vault = await mkdtemp(join(tmpdir(), "neuralabs-exam-"));
  try {
    const exam = { name: "Caderno.pdf", bytes: Uint8Array.of(37, 80, 68, 70) };
    const answerKey = { name: "Respostas.exe", bytes: Uint8Array.of(49, 65) };
    await expect(store.saveExamOriginals(vault, "exam-1", { exam, answerKey, questionPages: {} })).rejects.toThrow("filename");
    expect(await store.readExamIndex(vault, "exam-1")).toBeNull();
  } finally {
    await rm(vault, { recursive: true, force: true });
  }
});

it("accepts and reloads an exam above the old 10 MiB limit", async () => {
  const vault = await mkdtemp(join(tmpdir(), "neuralabs-exam-"));
  const bytes = new Uint8Array(11 * 1024 ** 2);
  try {
    await store.saveExamOriginals(vault, "large-exam", { exam: { name: "prova.pdf", bytes }, answerKey: null, questionPages: {} });
    expect((await store.readExamOriginal(vault, "large-exam", "exam"))?.bytes.length).toBe(bytes.length);
  } finally {
    await rm(vault, { recursive: true, force: true });
  }
});
