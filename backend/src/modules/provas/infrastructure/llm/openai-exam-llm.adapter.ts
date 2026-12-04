import { BadRequestException, Injectable } from '@nestjs/common';
import { OpenAI } from 'openai';
import { ResolveAiConfigUseCase } from '../../../settings/application/use-cases/resolve-ai-config.use-case';
import type { ExamLlmMessage, ExamLlmPort, ExamLlmRequest } from '../../domain/ports/exam-llm';
import { ExamLlmTimeoutError } from '../../domain/ports/exam-llm';
import { TokenUsageService, type RawUsage } from '../../../../token-usage/token-usage.service';

// Minimal slice of the OpenAI chat API this adapter relies on — keeps the SDK's
// surface from leaking and makes the adapter testable via createClient().
export interface ChatParams {
  model: string;
  temperature: number;
  response_format: { type: 'json_object' };
  messages: ExamLlmMessage[];
}
export interface ChatClient {
  chat: {
    completions: {
      create(
        params: ChatParams,
        options?: { signal: AbortSignal },
      ): Promise<{
        choices: Array<{ message: { content: string | null } | null }>;
        usage?: RawUsage;
      }>;
    };
  };
}

const DEFAULT_TEMPERATURE = 0.1;
const EXAM_PROVIDER_TIMEOUT_MS = 30 * 60_000;

// ACL over OpenAI for exam parsing: resolves the user's config (key/baseUrl/model)
// and runs a JSON-object chat completion. The only place that imports the SDK.
@Injectable()
export class OpenAiExamLlmAdapter implements ExamLlmPort {
  constructor(
    private readonly resolveConfig: ResolveAiConfigUseCase,
    private readonly tokens?: TokenUsageService,
  ) {}

  async complete(request: ExamLlmRequest): Promise<string> {
    const cfg = await this.resolveConfig.execute(request.userId);
    if (!cfg.apiKey)
      throw new BadRequestException('API key não configurada. Configure em Configurações.');
    const client = this.createClient({ apiKey: cfg.apiKey, baseURL: cfg.baseUrl });
    const params: ChatParams = {
      model: cfg.model,
      temperature: request.temperature ?? DEFAULT_TEMPERATURE,
      response_format: { type: 'json_object' },
      messages: request.messages,
    };
    const completion = request.signal
      ? client.chat.completions.create(params, { signal: request.signal })
      : client.chat.completions.create(params);
    const response = await completion.catch(handleExamProviderError);
    this.tokens?.record(request.userId, response.usage);
    return response.choices[0]?.message?.content ?? '';
  }

  // Seam for tests; production builds a real OpenAI client.
  protected createClient(config: { apiKey: string; baseURL: string }): ChatClient {
    return new OpenAI({
      ...config,
      timeout: EXAM_PROVIDER_TIMEOUT_MS,
      maxRetries: 0,
    }) as unknown as ChatClient;
  }
}

function handleExamProviderError(error: unknown): never {
  if (
    error instanceof OpenAI.APIConnectionTimeoutError ||
    (error instanceof OpenAI.APIError && [408, 504].includes(error.status ?? 0))
  ) {
    throw new ExamLlmTimeoutError();
  }
  throw error;
}
