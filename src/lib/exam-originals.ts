import type { ExamOriginalFile, ExamOriginalIndex, ExamOriginalKind, ImportedExamResult } from "@contracts/exam-originals";
import { getOfflineAccountScope } from "./api";
import { desktop, isDesktop } from "./vault-bridge";
import { readBrowserExamOriginals, writeBrowserExamOriginals } from "./exam-originals-db";
import { locateExamQuestionPages } from "./exam-source-pages";
import { openLocalPdf, readPdfPageTexts } from "./pdf-reader";

function browserExamKey(id: string): string {
  return JSON.stringify([getOfflineAccountScope(), id]);
}

export function isExamPdf(name: string): boolean {
  return /\.pdf$/i.test(name);
}

async function toOriginal(file: File): Promise<ExamOriginalFile> {
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
}

async function readExamPdfPages(bytes: Uint8Array): Promise<string[]> {
  const { signal } = new AbortController();
  const pdf = await openLocalPdf(bytes.slice(), signal);
  try {
    return await readPdfPageTexts(pdf, signal);
  } finally {
    pdf.close();
  }
}

/** Archives both source files and links questions by ID, e.g. archiveImportedExam(result, exam, key, questions). */
export async function archiveImportedExam(
  result: ImportedExamResult, examFile: File, answerFile: File | null, questions: { enunciado: string; numero: number }[],
): Promise<void> {
  const exam = await toOriginal(examFile);
  const answerKey = answerFile ? await toOriginal(answerFile) : null;
  const sources = questions.flatMap(({ enunciado, numero }, index) => {
    const id = result.questaoIds?.[index];
    return id ? [{ id, enunciado, numero }] : [];
  });
  const pages = isExamPdf(exam.name) && sources.length ? await readExamPdfPages(exam.bytes).catch(() => []) : [];
  const originals = { exam, answerKey, questionPages: locateExamQuestionPages(pages, sources) };
  if (isDesktop() && await desktop.vault.getPath()) {
    await desktop.vault.saveExamOriginals(result.provaId, originals);
    return;
  }
  await writeBrowserExamOriginals(browserExamKey(result.provaId), originals);
}

/** Lists available originals without loading vault file bytes, e.g. loadExamOriginalIndex(examId). */
export async function loadExamOriginalIndex(id: string): Promise<ExamOriginalIndex | null> {
  const vault = isDesktop() && await desktop.vault.getPath();
  const index = vault ? await desktop.vault.readExamIndex(id) : null;
  if (index) return index;
  const local = await readBrowserExamOriginals(browserExamKey(id));
  return local && { exam: local.exam.name, answerKey: local.answerKey?.name ?? null, questionPages: local.questionPages };
}

/** Opens an archived file, e.g. loadExamOriginal(examId, "answerKey"). */
export async function loadExamOriginal(id: string, kind: ExamOriginalKind): Promise<ExamOriginalFile | null> {
  const vault = isDesktop() && await desktop.vault.getPath();
  const original = vault ? await desktop.vault.readExamOriginal(id, kind) : null;
  return original ?? (await readBrowserExamOriginals(browserExamKey(id)))?.[kind] ?? null;
}
