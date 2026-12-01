import { GatewayTimeoutException } from '@nestjs/common';
import { expect, it } from 'vitest';
import { streamExamUpload } from './exam-upload-stream';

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

it('reports a provider timeout over the already-open response', async () => {
  const file = streamExamUpload(async () => {
    throw new GatewayTimeoutException('A IA demorou demais neste lote.');
  });
  const messages = file.getStream()[Symbol.asyncIterator]();
  expect(String((await messages.next()).value)).toContain(
    '"error":"A IA demorou demais neste lote."',
  );
});
