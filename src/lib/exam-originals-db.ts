import type { ArchivedExamIndex, ExamOriginals } from "@contracts/exam-originals";

const DATABASE = "neuralabs-exam-originals";
const STORE = "exams";
const INDEX = "source-index";

function archivedIndex(key: string, originals: ExamOriginals): ArchivedExamIndex {
  const [, examId] = JSON.parse(key) as [string | null, string];
  return { examId, exam: originals.exam.name, answerKey: originals.answerKey?.name ?? null, questionPages: originals.questionPages };
}

function upgradeExamIndexes(request: IDBOpenDBRequest, previousVersion: number): void {
  const db = request.result;
  if (previousVersion === 0) db.createObjectStore(STORE);
  const index = db.createObjectStore(INDEX);
  if (previousVersion === 0 || !request.transaction) return;
  const cursor = request.transaction.objectStore(STORE).openCursor();
  cursor.onsuccess = (): void => {
    const row = cursor.result;
    if (!row) return;
    const key = String(row.key);
    index.put(archivedIndex(key, row.value as ExamOriginals), key);
    row.continue();
  };
}

async function openExamOriginalsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = (event): void => upgradeExamIndexes(request, event.oldVersion);
    request.onsuccess = (): void => resolve(request.result);
    request.onerror = (): void => reject(request.error);
  });
}

/** Lists an account's original metadata without loading the archived files. */
export async function listBrowserExamIndexes(scope: string | null): Promise<ArchivedExamIndex[]> {
  const db = await openExamOriginalsDb();
  const prefix = JSON.stringify([scope]).slice(0, -1) + ",";
  try {
    return await new Promise((resolve, reject) => {
      const range = IDBKeyRange.bound(prefix, prefix + "\uffff");
      const request = db.transaction(INDEX).objectStore(INDEX).getAll(range);
      request.onsuccess = (): void => resolve(request.result as ArchivedExamIndex[]);
      request.onerror = (): void => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** Reads one browser-local archive, e.g. readBrowserExamOriginals(accountAndExamKey). */
export async function readBrowserExamOriginals(key: string): Promise<ExamOriginals | null> {
  const db = await openExamOriginalsDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(key);
      request.onsuccess = (): void => resolve((request.result as ExamOriginals | undefined) ?? null);
      request.onerror = (): void => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** Saves both originals in one browser transaction, e.g. writeBrowserExamOriginals(key, originals). */
export async function writeBrowserExamOriginals(key: string, originals: ExamOriginals): Promise<void> {
  const db = await openExamOriginalsDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([STORE, INDEX], "readwrite");
      transaction.oncomplete = (): void => resolve();
      transaction.onabort = (): void => reject(transaction.error);
      transaction.objectStore(STORE).put(originals, key);
      transaction.objectStore(INDEX).put(archivedIndex(key, originals), key);
    });
  } finally {
    db.close();
  }
}
