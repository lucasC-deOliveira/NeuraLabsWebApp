import { expect, it, vi } from 'vitest';
import { readLastExamPdfPages } from './read-last-exam-pdf-pages';

const pdf = vi.hoisted(() => ({
  getPage: vi.fn(),
  destroy: vi.fn(),
}));

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
  getDocument: () => ({
    promise: Promise.resolve({ numPages: 7, getPage: pdf.getPage }),
    destroy: pdf.destroy,
  }),
}));

it('reads only the last three physical pages in order and closes the document', async () => {
  pdf.getPage.mockImplementation(async (number: number) => ({
    getTextContent: async () => ({
      items: [{ str: `Page ${number}`, width: 40, transform: [10, 0, 0, 10, 0, 10] }],
    }),
  }));
  await expect(readLastExamPdfPages(Buffer.from('pdf'), 3)).resolves.toBe(
    'Page 5\n\nPage 6\n\nPage 7',
  );
  expect(pdf.getPage.mock.calls).toEqual([[5], [6], [7]]);
  expect(pdf.destroy).toHaveBeenCalledOnce();
});
