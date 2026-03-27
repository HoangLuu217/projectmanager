export type AgentRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type AgentFinding = {
  title: string;
  detail: string;
  severity: AgentRiskLevel;
};

export type AgentAction = {
  title: string;
  owner: 'PM' | 'DEV' | 'QA';
  deadline: string;
  reason: string;
};

export type ProjectAgentMetrics = {
  totalTasks: number;
  doneTasks: number;
  inProgressTasks: number;
  overdueTasks: number;
  highPriorityOpenTasks: number;
};

export type ProjectAgentResult = {
  summary: string;
  riskLevel: AgentRiskLevel;
  findings: AgentFinding[];
  actions: AgentAction[];
  metrics: ProjectAgentMetrics;
  provider: string;
  model: string;
};

export type LLMToolCall = {
  id: string;
  name: string;
  arguments: string;
};

export type LLMResponse = {
  content: string;
  toolCalls?: LLMToolCall[];
  provider: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
};
