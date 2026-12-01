export type ExamProcessingProgress =
  | { stage: "processing"; step?: "reading" | "figures" }
  | { stage: "processing"; step: "batches"; completed: number; total: number };

export type ExamUploadProgress = { stage: "upload"; percent: number | null } | ExamProcessingProgress;

export interface ExamUploadOptions {
  onProgress: (progress: ExamUploadProgress) => void;
  signal: AbortSignal;
}
