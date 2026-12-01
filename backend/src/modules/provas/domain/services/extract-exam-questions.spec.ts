import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  extractExamQuestions,
  countExamQuestions,
  examBlocksByNumero,
} from './extract-exam-questions';
import { cleanExamText } from './exam-text-cleaning';

const enem = cleanExamText(readFileSync(join(__dirname, '__fixtures__/enem-4pages.txt'), 'utf8'));

describe('extractExamQuestions (ENEM real)', () => {
  const questoes = extractExamQuestions(enem);

  it('extracts the questions in order as multiple-choice with 5 alternatives', () => {
    expect(questoes.length).toBeGreaterThanOrEqual(3);
    expect(questoes.slice(0, 3).map((q) => q.numero)).toEqual([91, 92, 93]);
    for (const q of questoes.slice(0, 3)) {
      expect(q.tipo).toBe('MULTIPLA_ESCOLHA');
      expect(q.alternativas).toHaveLength(5);
      expect(q.alternativas?.map((a) => a.letra)).toEqual(['A', 'B', 'C', 'D', 'E']);
      expect(q.gabarito).toBe('?');
    }
  });

  it('rejoins words broken across lines by pdf-parse', () => {
    const q91 = questoes.find((q) => q.numero === 91)!;
    expect(q91.enunciado).toContain('cajueiro');
    // "fe"+"nilação." and "des"+"carboxilação." were split across lines
    expect(q91.alternativas?.[1].texto).toBe('fenilação.');
    expect(q91.alternativas?.[4].texto).toBe('descarboxilação.');
    expect(q91.alternativas?.[0].texto).toBe('hidrólise.');
  });

  it('does not mistake a stem starting with "A " for an alternative', () => {
    const q92 = questoes.find((q) => q.numero === 92)!;
    expect(q92.enunciado).toContain('química nuclear');
    expect(q92.alternativas?.[0].texto).toContain('2,00');
  });

  // Regression: the last alternative of a page used to absorb the InDesign footer
  // and running header that fall right after it (e.g. Q94/Q96 alt E).
  it('does not leak page footers/headers into any alternative', () => {
    for (const q of questoes) {
      for (const alt of q.alternativas ?? []) {
        expect(alt.texto).not.toMatch(/\.ind[bd]/);
        expect(alt.texto).not.toContain('CADERNO');
      }
    }
  });
});

describe('countExamQuestions', () => {
  it('keeps the stem when it begins on the same line as the question number', () => {
    const text = 'QUESTÃO 13 — Qual é o resultado?\nA) Um\nB) Dois\nC) Três\nD) Quatro\nE) Cinco';
    expect(extractExamQuestions(text)[0]?.enunciado).toBe('Qual é o resultado?');
  });

  it('counts the question markers', () => {
    expect(countExamQuestions('QUESTÃO 1 ...\nQUESTÃO 2 ...')).toBe(2);
    expect(countExamQuestions('sem marcadores')).toBe(0);
  });
});

describe('examBlocksByNumero', () => {
  it('maps each question number to its full block text, marker included', () => {
    const blocks = examBlocksByNumero(enem);
    expect(blocks.get(91)).toMatch(/^QUEST[ÃA]O\s*91/i);
    expect(blocks.get(91)).toContain('cajueiro');
    // The block stops before the next marker (raw block text keeps pdf spacing).
    expect(blocks.get(91)).not.toContain('cobalto-60');
    expect(blocks.get(92)).toContain('cobalto-60');
  });
});
