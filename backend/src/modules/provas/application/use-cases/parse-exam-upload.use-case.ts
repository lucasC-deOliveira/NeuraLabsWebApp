import type {
  DocumentTextExtractor,
  UploadedDocument,
} from '../../domain/ports/document-text-extractor';
import type { ExamLlmPort } from '../../domain/ports/exam-llm';
import { ExamLlmTimeoutError } from '../../domain/ports/exam-llm';
import type { ExamFigureSource } from '../../domain/ports/exam-figure-source';
import type { ParsedUpload } from '../../domain/prova';
import { buildExamParsePrompt } from '../../domain/services/exam-parse-prompt';
import { parseExamResponse } from '../../domain/services/parse-exam-response';
import { cleanExamText } from '../../domain/services/exam-text-cleaning';
import {
  extractExamQuestions,
  examBlocksByNumero,
} from '../../domain/services/extract-exam-questions';
import {
  extractJudgmentItems,
  countJudgmentItems,
} from '../../domain/services/extract-judgment-items';
import { mergeQuestoes } from '../../domain/services/merge-questoes';
import { parseGabarito } from '../../domain/services/parse-gabarito';
import { applyGabarito, gabaritoCovers } from '../../domain/services/apply-gabarito';
import type { ParsedQuestao } from '../../domain/prova';
import { attachFiguresToQuestoes } from '../../domain/services/attach-figures';
import { examExtractionBatches } from '../../domain/services/exam-extraction-batches';
import type { ExamProcessingProgress } from '../../../../../../contracts/exam-upload-progress';
import type { CachePort } from '../../../cache/domain/cache-port';
import { createHash } from 'node:crypto';

// Low temperature: exam extraction is a faithful transcription task, not creative.
const PARSE_TEMPERATURE = 0.1;
// Trust the deterministic parser when it recognizes at least this share of the
// questions; otherwise the format is unfamiliar and we fall back to the LLM.
const DETERMINISTIC_CONFIDENCE = 0.7;
const EXAM_CHECKPOINT_TTL_MS = 60 * 60_000;
interface ExamParsingProgress {
  report: (progress: ExamProcessingProgress) => void;
  signal: AbortSignal;
  importId?: string;
}
interface ExamBatchOptions {
  userId: string;
  answerKey?: string;
  progress?: ExamParsingProgress;
}

/**
 * Parses an uploaded exam into structured questions. Tier 1 (no answer key):
 * deterministic parser for well-structured MC exams (ENEM) — no LLM tokens.
 * Tier 2 (surgical): only the blocks the deterministic parser can't read are
 * re-sent to the LLM, not the whole exam. Tier 3 (full LLM): unfamiliar format
 * or an answer key to cross-reference.
 * @example parseExamUpload.execute('u1', provaFile, gabaritoFile)
 * @example parseExamUpload.execute('u1', provaFile) // sem gabarito
 */
export class ParseExamUploadUseCase {
  constructor(
    private readonly extractor: DocumentTextExtractor,
    private readonly llm: ExamLlmPort,
    private readonly figures?: ExamFigureSource,
    private readonly checkpoints?: Pick<CachePort, 'getOrCompute'>,
  ) {}

  // allowLlm=false força extração só determinística (0 token) — o usuário pode
  // desligar a IA na extração; formatos incomuns podem perder questões.
  async execute(
    userId: string,
    prova: UploadedDocument,
    gabarito?: UploadedDocument,
    allowLlm = true,
    progress?: ExamParsingProgress,
  ): Promise<ParsedUpload> {
    const provaText = await this.readExamText(prova, progress);
    const upload = gabarito
      ? await this.parseWithGabarito(provaText, await this.readAnswerKey(gabarito, progress), {
          userId,
          allowLlm,
          progress,
        })
      : await this.parseWithoutGabarito(userId, provaText, allowLlm, progress);
    progress?.signal.throwIfAborted();
    progress?.report({ stage: 'processing', step: 'figures' });
    return this.withFigures(prova, reportMissingQuestions(provaText, upload));
  }

  private async readExamText(
    prova: UploadedDocument,
    progress?: ExamParsingProgress,
  ): Promise<string> {
    progress?.report({ stage: 'processing', step: 'reading' });
    // Pre-clean (drop cover/boilerplate) to cut tokens and improve coverage.
    const text = await this.extractor.extract(prova, 'exam');
    return cleanExamText(text, 'separate-wrapped-words');
  }

  // With an answer key, fill the deterministic (+surgical) prova parse from a
  // deterministic answer-key parse: the gabarito text never reaches the LLM, and
  // only the blocks the parser misses cost tokens. Falls back to the full LLM
  // cross-reference when the key or the prova isn't confidently recognized.
  private async readAnswerKey(
    gabarito: UploadedDocument,
    progress?: ExamParsingProgress,
  ): Promise<string> {
    progress?.signal.throwIfAborted();
    progress?.report({ stage: 'processing', step: 'answerKey' });
    return this.extractor.extract(gabarito);
  }

  private async parseWithGabarito(
    provaText: string,
    gabaritoText: string,
    options: ExamBatchOptions & { allowLlm: boolean },
  ): Promise<ParsedUpload> {
    const { userId, allowLlm, progress } = options;
    const gabaritos = parseGabarito(gabaritoText);
    const parsed = gabaritos.size
      ? await this.parseWithoutGabarito(userId, provaText, allowLlm, progress)
      : null;
    if (parsed && gabaritoCovers(parsed.questoes, gabaritos)) {
      progress?.report({ stage: 'processing', step: 'matching' });
      return { ...parsed, questoes: applyGabarito(parsed.questoes, gabaritos) };
    }
    if (!allowLlm) return parsed ?? { tituloSugerido: null, questoes: [] };
    const recovered = await this.parseBatches(provaText, { ...options, answerKey: gabaritoText });
    return mergeWithAnswerKey(parsed, recovered, gabaritos);
  }

  private async parseWithoutGabarito(
    userId: string,
    provaText: string,
    allowLlm: boolean,
    progress?: ExamParsingProgress,
  ): Promise<ParsedUpload> {
    const total = countJudgmentItems(provaText);
    const judgment = confidentUpload(extractJudgmentItems(provaText), total);
    if (!judgment) return this.parseMultipleChoice(userId, provaText, allowLlm, progress);
    if (!allowLlm || judgment.questoes.length >= total) return judgment;
    const recovered = await this.parseBatches(provaText, { userId, progress });
    return { ...recovered, questoes: mergeQuestoes(judgment.questoes, recovered.questoes) };
  }

  // Trusts the deterministic MC parse and sends only the blocks it couldn't read
  // to the LLM. A fully parsed exam costs 0 tokens; an unfamiliar one (few/no
  // recognized blocks) falls back to a full LLM parse.
  private async parseMultipleChoice(
    userId: string,
    provaText: string,
    allowLlm: boolean,
    progress?: ExamParsingProgress,
  ): Promise<ParsedUpload> {
    const blocks = examBlocksByNumero(provaText);
    const questoes = extractExamQuestions(provaText);
    if (!allowLlm) return { tituloSugerido: null, questoes };
    const confident = blocks.size > 0 && questoes.length >= blocks.size * DETERMINISTIC_CONFIDENCE;
    const missing = [...blocks.keys()].filter((n) => !questoes.some((q) => q.numero === n));
    if (confident && missing.length === 0) return { tituloSugerido: null, questoes };
    const text = confident ? surgicalText(blocks, missing) : provaText;
    const recovered = await this.parseBatches(text, { userId, progress });
    return {
      tituloSugerido: confident ? null : recovered.tituloSugerido,
      questoes: mergeQuestoes(questoes, recovered.questoes),
    };
  }

  private async parseBatches(text: string, options: ExamBatchOptions): Promise<ParsedUpload> {
    let result: ParsedUpload = { tituloSugerido: null, questoes: [] };
    const batches = examExtractionBatches(text);
    reportBatchProgress(options.progress, 0, batches.length);
    for (let completed = 0; completed < batches.length; ) {
      const extracted = await this.parseBatchOrSplit(batches[completed], options);
      if (Array.isArray(extracted)) {
        batches.splice(completed, 1, ...extracted);
        reportBatchProgress(options.progress, completed, batches.length, true);
      } else {
        result = mergeBatchUpload(result, extracted);
        reportBatchProgress(options.progress, ++completed, batches.length);
      }
    }
    return result;
  }

  private parseBatchOrSplit(
    batch: string,
    options: ExamBatchOptions,
  ): Promise<ParsedUpload | string[]> {
    const { userId, answerKey, progress } = options;
    progress?.signal.throwIfAborted();
    const extract = (): Promise<ParsedUpload | string[]> =>
      this.parseBatch(userId, batch, answerKey, progress?.signal).catch((error: unknown) =>
        splitTimedOutBatch(error, batch, progress?.signal),
      );
    if (!progress?.importId || !this.checkpoints) return extract();
    const digest = createHash('sha256')
      .update(JSON.stringify([userId, progress.importId, batch, answerKey]))
      .digest('hex');
    return this.checkpoints.getOrCompute(`exam-import:${digest}`, EXAM_CHECKPOINT_TTL_MS, extract);
  }

  private async parseBatch(
    userId: string,
    batch: string,
    answerKey?: string,
    signal?: AbortSignal,
  ): Promise<ParsedUpload> {
    signal?.throwIfAborted();
    const messages = buildExamParsePrompt(batch, answerKey);
    const content = await this.llm.complete({
      userId,
      messages,
      temperature: PARSE_TEMPERATURE,
      signal,
    });
    return parseExamResponse(content);
  }

  // Figures are best-effort AND time-bounded. Scanning every PDF page with pdfjs is
  // slow (or stalls) on large text-heavy exams, so: skip it entirely for pure
  // judgment exams (CEBRASPE Certo/Errado have no per-question figures), and cap it
  // with a timeout for the rest — a slow scan degrades to a text-only parse instead
  // of hanging the request.
  private async withFigures(prova: UploadedDocument, upload: ParsedUpload): Promise<ParsedUpload> {
    const hasMultiplaEscolha = upload.questoes.some((q) => q.tipo === 'MULTIPLA_ESCOLHA');
    if (!this.figures || !hasMultiplaEscolha) return upload;
    try {
      const layout = await withTimeout(this.figures.extractLayout(prova), FIGURE_TIMEOUT_MS);
      return { ...upload, questoes: attachFiguresToQuestoes(upload.questoes, layout.pages) };
    } catch {
      return upload;
    }
  }
}

function reportBatchProgress(
  progress: ExamParsingProgress | undefined,
  completed: number,
  total: number,
  retrying?: boolean,
): void {
  progress?.report({ stage: 'processing', step: 'batches', completed, total, retrying });
}

function splitTimedOutBatch(error: unknown, batch: string, signal?: AbortSignal): string[] {
  signal?.throwIfAborted();
  if (!(error instanceof ExamLlmTimeoutError)) throw error;
  const blocks = [...examBlocksByNumero(batch).values()];
  if (blocks.length < 2) throw error;
  const middle = batch.indexOf(blocks[Math.ceil(blocks.length / 2)]);
  if (middle <= 0) throw error;
  return [batch.slice(0, middle), batch.slice(middle)];
}

function mergeBatchUpload(previous: ParsedUpload, next: ParsedUpload): ParsedUpload {
  return {
    tituloSugerido: previous.tituloSugerido ?? next.tituloSugerido,
    questoes: mergeQuestoes(previous.questoes, next.questoes),
  };
}

function reportMissingQuestions(text: string, upload: ParsedUpload): ParsedUpload {
  const found = new Set(upload.questoes.map((question) => question.numero));
  const missing = [...examBlocksByNumero(text).keys()].filter((number) => !found.has(number));
  return missing.length > 0 ? { ...upload, missingQuestionNumbers: missing } : upload;
}

function mergeWithAnswerKey(
  parsed: ParsedUpload | null,
  recovered: ParsedUpload,
  gabaritos: Map<number, string>,
): ParsedUpload {
  const inferred = new Map(
    recovered.questoes.map((question) => [question.numero, question.gabarito]),
  );
  const verified = new Map([...inferred, ...gabaritos]);
  return {
    ...recovered,
    questoes: applyGabarito(mergeQuestoes(parsed?.questoes ?? [], recovered.questoes), verified),
  };
}

// Upper bound for figure extraction; past it we keep the (already parsed) text.
const FIGURE_TIMEOUT_MS = Number(process.env.PROVA_FIGURE_TIMEOUT_MS) || 45_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer)) as Promise<T>;
}

/** Concatenates the raw text of the missing blocks (markers included) for the LLM. */
function surgicalText(blocks: Map<number, string>, missing: number[]): string {
  return missing
    .map((numero) => blocks.get(numero))
    .filter((text): text is string => text !== undefined)
    .join('\n\n');
}

function confidentUpload(questoes: ParsedQuestao[], total: number): ParsedUpload | null {
  if (questoes.length > 0 && questoes.length >= total * DETERMINISTIC_CONFIDENCE) {
    return { tituloSugerido: null, questoes };
  }
  return null;
}
