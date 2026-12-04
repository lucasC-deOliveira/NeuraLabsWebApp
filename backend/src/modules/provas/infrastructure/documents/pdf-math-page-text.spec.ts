import { describe, expect, it } from 'vitest';
import { renderExamMathText, type PdfExamTextItem } from './pdf-math-page-text';

function glyph(str: string, x: number, y: number, size: number, width: number): PdfExamTextItem {
  return { str, width, transform: [size, 0, 0, size, x, y] };
}

describe('renderExamMathText', () => {
  it('preserves word gaps between runs and spaces across visual line wraps', () => {
    expect(
      renderExamMathText([
        glyph('Observe', 0, 50, 10, 35),
        glyph('a imagem', 39, 50, 10, 42),
        glyph('e responda.', 0, 36, 10, 50),
      ]),
    ).toBe('Observe a imagem \ne responda.');
  });
  it('preserves a raised exponent with leading zeroes and rejoins the baseline', () => {
    expect(
      renderExamMathText([
        glyph('Calcule 10', 0, 50, 10, 44),
        glyph('0', 44, 54, 6, 3),
        glyph('5', 47, 54, 6, 3),
        glyph(' e compare com 1005.', 50, 50, 10, 95),
      ]),
    ).toBe('Calcule $10^{05}$ e compare com 1005.');
  });

  it('keeps adjacent same-size digits and unrelated raised numbers as plain text', () => {
    expect(
      renderExamMathText([
        glyph('10', 0, 50, 10, 10),
        glyph('05', 10, 50, 10, 10),
        glyph('7', 70, 54, 6, 3),
      ]),
    ).toBe('1005\n7');
  });

  it('converts explicit superscript glyphs already in a text run', () => {
    expect(renderExamMathText([glyph('10⁻⁰⁵', 0, 50, 10, 24)])).toBe('$10^{-05}$');
  });
});
