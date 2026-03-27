import axios from 'axios';
import { AgentProvider } from './provider.interface';
import { AgentAnalyzeOptions } from './provider.interface';
import { LLMResponse } from '../types';

type OpenAIChoice = {
  message?: {
    content?: string | null;
    tool_calls?: Array<{
      id: string;
      type: string;
      function: {
        name: string;
        arguments: string;
      };
    }>;
  };
};

type OpenAIUsage = {
  prompt_tokens?: number;
  completion_tokens?: number;
};

type OpenAIResponse = {
  choices?: OpenAIChoice[];
  usage?: OpenAIUsage;
  model?: string;
};

export class OpenAICompatibleProvider implements AgentProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly baseUrl: string,
  ) {}

  async analyze(systemPrompt: string, userPrompt: string, options?: AgentAnalyzeOptions): Promise<LLMResponse> {
    const url = this.baseUrl.replace(/\/$/, '');
    const responseType = options?.responseType || 'json';
    const payload: Record<string, unknown> = {
      model: this.model,
      temperature: options?.temperature ?? 0.2,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    };

    if (responseType === 'json') {
      payload.response_format = { type: 'json_object' };
    }

    if (options?.tools && options.tools.length > 0) {
      payload.tools = options.tools;
      // You can also add payload.tool_choice if needed
    }

    const { data } = await axios.post<OpenAIResponse>(
      `${url}/chat/completions`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      },
    );

    const message = data.choices?.[0]?.message;
    const content = message?.content?.trim() || '';
    const toolCalls = message?.tool_calls?.map(tc => ({
      id: tc.id,
      name: tc.function.name,
      arguments: tc.function.arguments,
    }));

    if (!content && (!toolCalls || toolCalls.length === 0)) {
      throw new Error('AI provider returned empty content and no tool calls');
    }

    return {
      content,
      toolCalls,
      provider: 'openai-compatible',
      model: data.model || this.model,
      inputTokens: data.usage?.prompt_tokens || 0,
      outputTokens: data.usage?.completion_tokens || 0,
    };
  }
}
