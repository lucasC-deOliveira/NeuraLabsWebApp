import type { ExamOriginals } from "@contracts/exam-originals";

const DATABASE = "neuralabs-exam-originals";
const STORE = "exams";

async function openExamOriginalsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = (): void => { request.result.createObjectStore(STORE); };
    request.onsuccess = (): void => resolve(request.result);
    request.onerror = (): void => reject(request.error);
  });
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
      const transaction = db.transaction(STORE, "readwrite");
      transaction.oncomplete = (): void => resolve();
      transaction.onabort = (): void => reject(transaction.error);
      transaction.objectStore(STORE).put(originals, key);
    });
  } finally {
    db.close();
  }
}
