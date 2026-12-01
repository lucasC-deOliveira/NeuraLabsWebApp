import { describe, it, expect } from 'vitest';
import { buildExamParsePrompt } from './exam-parse-prompt';

describe('buildExamParsePrompt', () => {
  it('embeds both texts under their section headers', () => {
    const [message] = buildExamParsePrompt('CONTEUDO PROVA', 'CONTEUDO GABARITO');
    expect(message.role).toBe('user');
    expect(message.content).toContain('=== PROVA ===\nCONTEUDO PROVA');
    expect(message.content).toContain('=== GABARITO ===\nCONTEUDO GABARITO');
  });

  it('includes complete inputs supplied by the batch planner', () => {
    const [message] = buildExamParsePrompt('p'.repeat(20000), 'g'.repeat(10000));
    expect(message.content).toContain('p'.repeat(20000));
    expect(message.content).toContain('g'.repeat(10000));
  });

  it('omits the gabarito section and asks for "?" when no answer key is given', () => {
    const [message] = buildExamParsePrompt('CONTEUDO PROVA');
    expect(message.content).toContain('=== PROVA ===\nCONTEUDO PROVA');
    expect(message.content).not.toContain('=== GABARITO ===');
    expect(message.content).toContain('Não há gabarito disponível.');
  });
});
