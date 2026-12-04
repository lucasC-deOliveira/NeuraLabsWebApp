import { GatewayTimeoutException, HttpException, Logger, StreamableFile } from '@nestjs/common';
import { PassThrough } from 'node:stream';
import type { ExamProcessingProgress } from '../../../contracts/exam-upload-progress';
import type { ParsedUpload } from '../modules/provas/domain/prova';
import { ExamLlmTimeoutError } from '../modules/provas/domain/ports/exam-llm';

type StreamExam = (progress: {
  report: (progress: ExamProcessingProgress) => void;
  signal: AbortSignal;
}) => Promise<ParsedUpload>;
interface ExamStreamConnection {
  once(event: 'close', listener: () => void): void;
  removeListener(event: 'close', listener: () => void): void;
}

const logger = new Logger('ExamUploadStream');
const EXAM_HEARTBEAT_MS = 15_000;

/** Streams stage updates and one final result for a multipart upload. */
export function streamExamUpload(
  parse: StreamExam,
  response?: ExamStreamConnection,
): StreamableFile {
  const stream = new PassThrough();
  const controller = new AbortController();
  const disconnect = (): void => {
    stream.destroy();
  };
  const heartbeat = setInterval(() => {
    // Empty NDJSON lines keep the transport alive without reporting invented progress.
    if (!stream.destroyed && !stream.writableNeedDrain) stream.write('\n');
  }, EXAM_HEARTBEAT_MS);
  response?.once('close', disconnect);
  stream.once('close', () => {
    clearInterval(heartbeat);
    response?.removeListener('close', disconnect);
    controller.abort();
  });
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
  if (error instanceof ExamLlmTimeoutError) return examUploadTimeoutResponse().message;
  if (error instanceof HttpException && error.getStatus() < 500) return error.message;
  logger.warn({
    event: 'exam_upload_failed',
    errorType: error instanceof Error ? error.name : 'unknown',
  });
  if (error instanceof HttpException) return error.message;
  return 'A extração foi interrompida. Confira os arquivos e tente novamente.';
}

export function examUploadTimeoutResponse(): GatewayTimeoutException {
  return new GatewayTimeoutException(
    'O provedor de IA encerrou a conexão por tempo limite. Use Retomar importação para tentar o trecho novamente.',
  );
}
