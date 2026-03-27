import { LLMResponse } from '../types';

export type AgentAnalyzeOptions = {
  responseType?: 'json' | 'text';
  temperature?: number;
  tools?: any[];
};

export interface AgentProvider {
  analyze(systemPrompt: string, userPrompt: string, options?: AgentAnalyzeOptions): Promise<LLMResponse>;
}
