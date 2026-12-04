export type ExamProcessingProgress =
  | { stage: "processing"; step?: "reading" | "answerKey" | "matching" | "figures" }
  | { stage: "processing"; step: "batches"; completed: number; total: number; retrying?: boolean };

export type ExamUploadProgress = { stage: "upload"; percent: number | null } | ExamProcessingProgress;

export interface ExamUploadOptions {
  onProgress: (progress: ExamUploadProgress) => void;
  signal: AbortSignal;
  importId?: string;
}
