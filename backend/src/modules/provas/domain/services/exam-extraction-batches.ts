import { examBlocksByNumero } from './extract-exam-questions';

const BATCH_CHAR_LIMIT = 6000;
const OVERLAP_CHARS = 900;

function packQuestionBlocks(blocks: string[]): string[] {
  const batches: string[] = [];
  let current = '';
  for (const block of blocks) {
    if (current && current.length + block.length + 2 > BATCH_CHAR_LIMIT) {
      batches.push(current);
      current = '';
    }
    current = current ? `${current}\n\n${block}` : block;
  }
  if (current) batches.push(current);
  return batches;
}

function splitUnmarkedExam(text: string): string[] {
  const batches: string[] = [];
  let start = 0;
  while (start < text.length) {
    const limit = Math.min(start + BATCH_CHAR_LIMIT, text.length);
    const line = text.lastIndexOf('\n', limit);
    const end = limit < text.length && line > limit - OVERLAP_CHARS ? line : limit;
    batches.push(text.slice(start, end));
    if (end === text.length) break;
    start = end - OVERLAP_CHARS;
  }
  return batches;
}

/** Batches the entire document without clipping question blocks, e.g. examExtractionBatches(examText). */
export function examExtractionBatches(text: string): string[] {
  if (text.length <= BATCH_CHAR_LIMIT) return [text];
  const blocks = [...examBlocksByNumero(text).values()];
  return blocks.length > 0 ? packQuestionBlocks(blocks) : splitUnmarkedExam(text);
}
