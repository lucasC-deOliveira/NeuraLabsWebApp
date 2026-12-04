import { describe, expect, it, vi } from 'vitest';
import type {
  DocumentTextExtractor,
  UploadedDocument,
} from '../../domain/ports/document-text-extractor';
import {
  ExamLlmTimeoutError,
  type ExamLlmPort,
  type ExamLlmRequest,
} from '../../domain/ports/exam-llm';
import type { CachePort } from '../../../cache/domain/cache-port';
import { ParseExamUploadUseCase } from './parse-exam-upload.use-case';

class FakeExamCheckpoints implements Pick<CachePort, 'getOrCompute'> {
  private readonly entries = new Map<string, unknown>();

  async getOrCompute<T>(key: string, _ttlMs: number, compute: () => Promise<T>): Promise<T> {
    if (this.entries.has(key)) return this.entries.get(key) as T;
    const result = await compute();
    this.entries.set(key, result);
    return result;
  }
}

class StubExtractor implements DocumentTextExtractor {
  constructor(private readonly text: string) {}
  async extract(): Promise<string> {
    return this.text;
  }
}

class FakeExamLlm implements ExamLlmPort {
  lastRequest: ExamLlmRequest | null = null;
  constructor(private readonly response: string | ((request: ExamLlmRequest) => string)) {}
  async complete(request: ExamLlmRequest): Promise<string> {
    this.lastRequest = request;
    return typeof this.response === 'function' ? this.response(request) : this.response;
  }
}

const file = (name: string): UploadedDocument => ({
  buffer: Buffer.from(''),
  mimetype: 'text/plain',
  originalname: name,
});

describe('exam upload recovery', () => {
  it('retries a timed-out batch in smaller groups without dropping questions', async () => {
    const report = vi.fn();
    const llm = new FakeExamLlm(({ messages }) => {
      const numbers = [...messages[0].content.matchAll(/QUESTÃO (\d+)/g)];
      if (numbers.length > 1) throw new ExamLlmTimeoutError();
      return JSON.stringify({
        questoes: numbers.map((match) => ({
          numero: Number(match[1]),
          enunciado: 'Question text',
        })),
      });
    });
    const result = await new ParseExamUploadUseCase(
      new StubExtractor('QUESTÃO 1\nFirst question\n\nQUESTÃO 2\nSecond question'),
      llm,
    ).execute('u1', file('prova.txt'), undefined, true, {
      report,
      signal: new AbortController().signal,
    });
    expect(result.questoes.map(({ numero }) => numero)).toEqual([1, 2]);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ retrying: true, total: 2 }));
  });

  it('resumes the failed question without calling the provider for completed work', async () => {
    let shouldFail = true;
    const extract = vi.fn(({ messages }: ExamLlmRequest) => {
      const numbers = [...messages[0].content.matchAll(/QUESTÃO (\d+)/g)];
      if (numbers.length > 1) throw new ExamLlmTimeoutError();
      const numero = Number(numbers[0][1]);
      if (numero === 2 && shouldFail) {
        shouldFail = false;
        throw new ExamLlmTimeoutError();
      }
      return JSON.stringify({ questoes: [{ numero, enunciado: `Question ${numero}` }] });
    });
    const useCase = new ParseExamUploadUseCase(
      new StubExtractor('QUESTÃO 1\nFirst question\n\nQUESTÃO 2\nSecond question'),
      new FakeExamLlm(extract),
      undefined,
      new FakeExamCheckpoints(),
    );
    const resume = () =>
      useCase.execute('u1', file('prova.txt'), undefined, true, {
        report: vi.fn(),
        signal: new AbortController().signal,
        importId: 'sample-import',
      });
    await expect(resume()).rejects.toBeInstanceOf(ExamLlmTimeoutError);
    expect((await resume()).questoes.map(({ numero }) => numero)).toEqual([1, 2]);
    expect(extract).toHaveBeenCalledTimes(4);
    expect(extract.mock.lastCall?.[0].messages[0].content).not.toContain('QUESTÃO 1');
  });
});
