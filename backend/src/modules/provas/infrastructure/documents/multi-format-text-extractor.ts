import { Injectable } from '@nestjs/common';
import * as mammoth from 'mammoth';
import { renderExamPdfPage } from './pdf-math-page-text';
import { readLastExamPdfPages } from './read-last-exam-pdf-pages';
import { UnsupportedDocumentFormatError } from '../../domain/errors';
import type {
  DocumentTextExtractor,
  UploadedDocument,
} from '../../domain/ports/document-text-extractor';

// pdf-parse is a CJS module; require() avoids the "not callable" TS error with import *
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse') as (
  buf: Buffer,
  options?: { max?: number; pagerender?: typeof renderExamPdfPage },
) => Promise<{ text: string }>;

// ACL over the document parsing libraries (pdf-parse, mammoth). The only place
// that imports them; the core depends solely on the DocumentTextExtractor port.
// `maxPdfPages` caps how many PDF pages are read (0 = all) — useful to bound
// cost/latency, e.g. PROVA_MAX_PAGES=2 while testing.
@Injectable()
export class MultiFormatTextExtractor implements DocumentTextExtractor {
  constructor(
    private readonly maxPdfPages = 0,
    private readonly lastExamPages = 0,
  ) {}

  async extract(document: UploadedDocument, role?: 'exam'): Promise<string> {
    const { buffer, mimetype, originalname } = document;
    const ext = originalname.split('.').pop()?.toLowerCase() ?? '';

    if (ext === 'pdf' || mimetype === 'application/pdf') {
      return this.extractPdf(buffer, role);
    }
    if (ext === 'docx' || mimetype === DOCX_MIME) {
      return (await mammoth.extractRawText({ buffer })).value;
    }
    if (ext === 'txt' || mimetype === 'text/plain') {
      return buffer.toString('utf-8');
    }
    throw new UnsupportedDocumentFormatError(ext);
  }

  private async extractPdf(buffer: Buffer, role?: 'exam'): Promise<string> {
    if (role === 'exam' && this.lastExamPages > 0)
      return readLastExamPdfPages(buffer, this.lastExamPages);
    const { text } = await pdfParse(buffer, {
      max: this.maxPdfPages,
      pagerender: renderExamPdfPage,
    });
    return text;
  }
}

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
