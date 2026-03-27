import { AgentProvider } from './providers/provider.interface';
import { MockAgentProvider } from './providers/mock.provider';
import { OpenAICompatibleProvider } from './providers/openai-compatible.provider';

export const createAgentProvider = (): AgentProvider => {
  const provider = (process.env.AI_AGENT_PROVIDER || 'mock').toLowerCase();

  if (provider === 'openai-compatible') {
    const apiKey = process.env.AI_AGENT_API_KEY || '';
    const model = process.env.AI_AGENT_MODEL || 'gpt-4o-mini';
    const baseUrl = process.env.AI_AGENT_BASE_URL || 'https://api.openai.com/v1';

    if (!apiKey) {
      throw new Error('AI_AGENT_API_KEY is required when AI_AGENT_PROVIDER=openai-compatible');
    }

    return new OpenAICompatibleProvider(apiKey, model, baseUrl);
  }

  return new MockAgentProvider();
};
