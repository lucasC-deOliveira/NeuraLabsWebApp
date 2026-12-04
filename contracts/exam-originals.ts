export type ExamOriginalKind = "exam" | "answerKey";

export interface ExamOriginalFile {
  name: string;
  bytes: Uint8Array;
}

export interface ExamOriginalIndex {
  exam: string;
  answerKey: string | null;
  questionPages: Record<string, number>;
}

export interface ArchivedExamIndex extends ExamOriginalIndex {
  examId: string;
}

export interface ExamOriginals {
  exam: ExamOriginalFile;
  answerKey: ExamOriginalFile | null;
  questionPages: ExamOriginalIndex["questionPages"];
}

export interface ImportedExamResult {
  provaId: string;
  questaoIds?: string[];
}
