import { HttpException, Logger, StreamableFile } from '@nestjs/common';
import { PassThrough } from 'node:stream';
import type { ExamProcessingProgress } from '../../../contracts/exam-upload-progress';
import type { ParsedUpload } from '../modules/provas/domain/prova';

type StreamExam = (progress: {
  report: (progress: ExamProcessingProgress) => void;
  signal: AbortSignal;
}) => Promise<ParsedUpload>;

const logger = new Logger('ExamUploadStream');

/** Streams stage updates and one final result for a multipart upload. */
export function streamExamUpload(parse: StreamExam): StreamableFile {
  const stream = new PassThrough();
  const controller = new AbortController();
  stream.once('close', () => controller.abort());
  const report = (progress: ExamProcessingProgress): void => {
    if (!stream.destroyed) stream.write(`${JSON.stringify({ progress })}\n`);
  };
  void Promise.resolve()
    .then(() => parse({ report, signal: controller.signal }))
    .then(
      (result) => {
        if (!stream.destroyed) stream.end(`${JSON.stringify({ result })}\n`);
      },
      (error: unknown) => {
        if (!stream.destroyed) stream.end(`${JSON.stringify({ error: examStreamError(error) })}\n`);
      },
    );
  return new StreamableFile(stream, { type: 'application/x-ndjson; charset=utf-8' });
}

function examStreamError(error: unknown): string {
  if (error instanceof HttpException && error.getStatus() < 500) return error.message;
  logger.warn({
    event: 'exam_upload_failed',
    errorType: error instanceof Error ? error.name : 'unknown',
  });
  if (error instanceof HttpException) return error.message;
  return 'A extração foi interrompida. Confira os arquivos e tente novamente.';
}
