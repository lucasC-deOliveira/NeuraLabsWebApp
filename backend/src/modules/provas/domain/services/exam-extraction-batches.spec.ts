import { expect, it } from 'vitest';
import { examExtractionBatches } from './exam-extraction-batches';

it('keeps complete numbered question blocks beyond the old 12,000 character cutoff', () => {
  const blocks = Array.from(
    { length: 24 },
    (_, index) => `QUESTÃO ${index + 1}\n${'enunciado longo '.repeat(40)}\nA) Primeira\nB) Última`,
  );
  const batches = examExtractionBatches(blocks.join('\n\n'));
  expect(batches.join('\n\n')).toBe(blocks.join('\n\n'));
  expect(batches.length).toBeGreaterThan(2);
  expect(batches.at(-1)).toContain('QUESTÃO 24');
});

it('keeps the tail when the exam has no recognized question headings', () => {
  const text = `${'Texto da prova com numeração não reconhecida.\n'.repeat(400)}Última questão.`;
  const batches = examExtractionBatches(text);
  expect(batches.length).toBeGreaterThan(1);
  expect(batches.at(-1)).toContain('Última questão.');
});
