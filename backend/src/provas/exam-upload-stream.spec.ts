import { expect, it, vi } from 'vitest';
import { EventEmitter, once } from 'node:events';
import { streamExamUpload } from './exam-upload-stream';
import { ExamLlmTimeoutError } from '../modules/provas/domain/ports/exam-llm';

it('emits progress before extraction finishes', async () => {
  let finish: () => void = () => undefined;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const file = streamExamUpload(async ({ report }) => {
    report({ stage: 'processing', step: 'batches', completed: 0, total: 6 });
    await pending;
    return { tituloSugerido: null, questoes: [] };
  });
  const messages = file.getStream()[Symbol.asyncIterator]();
  const progress = await messages.next();
  expect(String(progress.value)).toContain('"total":6');
  finish();
  const result = await messages.next();
  expect(String(result.value)).toContain('"result":{"tituloSugerido":null,"questoes":[]}');
});

it('reports an unsplittable provider timeout over the already-open response', async () => {
  const file = streamExamUpload(async () => {
    throw new ExamLlmTimeoutError();
  });
  const messages = file.getStream()[Symbol.asyncIterator]();
  expect(String((await messages.next()).value)).toContain(
    '"error":"O provedor de IA encerrou a conexão por tempo limite.',
  );
});

it('keeps an idle extraction stream active and aborts it on client disconnect', async () => {
  vi.useFakeTimers();
  try {
    const response = new EventEmitter();
    const aborted = vi.fn();
    const file = streamExamUpload(
      ({ signal }) =>
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => {
            aborted();
            reject(signal.reason);
          }),
        ),
      response,
    );
    const messages = file.getStream()[Symbol.asyncIterator]();
    const heartbeat = messages.next();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(String((await heartbeat).value)).toBe('\n');
    const closed = once(file.getStream(), 'close');
    response.emit('close');
    await closed;
    expect(aborted).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
