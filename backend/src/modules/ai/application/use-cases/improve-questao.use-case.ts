import { parseAiJson } from '../../domain/services/ai-json';
import {
  improveQuestaoMessages,
  improveQuestaoMaxTokens,
  normalizeOperations,
  parseImprovedQuestao,
  questionResolutionMessages,
  type ImprovedQuestao,
  type QuestaoContent,
} from '../../domain/services/improve-questao';
import type { LlmPort } from '../../domain/ports/llm-port';

export interface ImproveQuestaoInput extends QuestaoContent {
  operations: unknown; // validado em normalizeOperations
  resolutionOnly?: unknown;
}

function questionContent(input: ImproveQuestaoInput): QuestaoContent {
  return {
    tipo: input.tipo ?? '',
    enunciado: input.enunciado ?? '',
    alternativas: Array.isArray(input.alternativas) ? input.alternativas : [],
    gabarito: input.gabarito ?? '',
    explicacao: input.explicacao ?? '',
  };
}

/**
 * Melhora uma questão com IA aplicando só as operações escolhidas. Uma chamada, sem
 * contexto do grafo — barato. Preserva gabarito, letras e quantidade de alternativas;
 * campos omitidos pelo modelo ficam inalterados.
 * @example improveQuestao.execute('u1', { tipo, enunciado, alternativas, gabarito, explicacao, operations })
 */
export class ImproveQuestaoUseCase {
  constructor(private readonly llm: LlmPort) {}

  async execute(userId: string, input: ImproveQuestaoInput): Promise<ImprovedQuestao> {
    const content = questionContent(input);
    const resolutionOnly = input.resolutionOnly === true;
    const messages = resolutionOnly
      ? questionResolutionMessages(content)
      : improveQuestaoMessages(content, normalizeOperations(input.operations));
    const raw = await this.llm.complete({
      userId,
      maxTokens: resolutionOnly ? 2500 : improveQuestaoMaxTokens(content),
      messages,
    });
    const improved = parseImprovedQuestao(parseAiJson(raw || '{}'), content);
    if (!resolutionOnly) return improved;
    const { enunciado, alternativas } = content;
    return { enunciado, alternativas, explicacao: improved.explicacao };
  }
}
