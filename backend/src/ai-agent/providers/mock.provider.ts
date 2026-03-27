import { AgentProvider } from './provider.interface';
import { AgentAnalyzeOptions } from './provider.interface';
import { LLMResponse } from '../types';

type Metrics = {
  totalTasks: number;
  doneTasks: number;
  inProgressTasks: number;
  overdueTasks: number;
  highPriorityOpenTasks: number;
};

const defaultMetrics: Metrics = {
  totalTasks: 0,
  doneTasks: 0,
  inProgressTasks: 0,
  overdueTasks: 0,
  highPriorityOpenTasks: 0,
};

const clampMetrics = (raw: any): Metrics => ({
  totalTasks: Number(raw?.totalTasks || 0),
  doneTasks: Number(raw?.doneTasks || 0),
  inProgressTasks: Number(raw?.inProgressTasks || 0),
  overdueTasks: Number(raw?.overdueTasks || 0),
  highPriorityOpenTasks: Number(raw?.highPriorityOpenTasks || 0),
});

const deriveRisk = (metrics: Metrics): 'LOW' | 'MEDIUM' | 'HIGH' => {
  const openTasks = Math.max(metrics.totalTasks - metrics.doneTasks, 0);
  if (metrics.overdueTasks > 0 || metrics.highPriorityOpenTasks >= 3) {
    return 'HIGH';
  }
  if (openTasks > metrics.doneTasks) {
    return 'MEDIUM';
  }
  return 'LOW';
};

const extractMetrics = (userPrompt: string): Metrics => {
  // analyze-project prompt: full JSON payload
  try {
    const parsed = JSON.parse(userPrompt);
    if (parsed?.metrics) {
      return clampMetrics(parsed.metrics);
    }
  } catch {
    // ignore and fallback to chat-project format parser
  }

  // chat-project prompt format: "Metrics: {...}"
  const metricsLine = userPrompt.match(/Metrics:\s*(\{[^\n]+\})/);
  if (metricsLine?.[1]) {
    try {
      return clampMetrics(JSON.parse(metricsLine[1]));
    } catch {
      return defaultMetrics;
    }
  }

  return defaultMetrics;
};

export class MockAgentProvider implements AgentProvider {
  async analyze(_systemPrompt: string, _userPrompt: string, options?: AgentAnalyzeOptions): Promise<LLMResponse> {
    const metrics = extractMetrics(_userPrompt);
    const riskLevel = deriveRisk(metrics);
    const openTasks = Math.max(metrics.totalTasks - metrics.doneTasks, 0);

    if (options?.responseType === 'text') {
      let answer: string;
      if (metrics.totalTasks === 0) {
        answer =
          'Minh chua thay task nao trong pham vi project/sprint ban gui, nen chua the danh gia chinh xac. Ban kiem tra lai projectId/sprintId hoac du lieu task truoc nhe.';
      } else {
        answer = `Minh da phan tich nhanh: tong ${metrics.totalTasks} task, da xong ${metrics.doneTasks}, dang mo ${openTasks}, qua han ${metrics.overdueTasks}. Muc rui ro hien tai la ${riskLevel}. Ban nen uu tien xu ly task qua han truoc, sau do giam so task uu tien cao dang mo (${metrics.highPriorityOpenTasks} task).`;
      }

      // Giả lập nhận diện ý định tạo task
      const lowerPrompt = _userPrompt.toLowerCase();
      if (lowerPrompt.includes('tạo task') || lowerPrompt.includes('create task')) {
        const titleMatch = _userPrompt.match(/(?:tạo task|create task)\s+([^.]+)/i);
        const mockedTitle = titleMatch ? titleMatch[1].trim() : 'Task mới (Mock)';
        return {
          content: 'Vâng, mình đang làm theo yêu cầu của bạn...',
          toolCalls: [
            {
              id: 'mock_call_1',
              name: 'create_task',
              arguments: JSON.stringify({
                title: mockedTitle,
                description: 'Được tạo qua Mock Agent',
                priority: 'MEDIUM'
              })
            }
          ],
          provider: 'mock',
          model: 'rule-seeded-mock-v1',
          inputTokens: 0,
          outputTokens: 0,
        };
      }

      return {
        content: answer,
        provider: 'mock',
        model: 'rule-seeded-mock-v1',
        inputTokens: 0,
        outputTokens: 0,
      };
    }

    if (metrics.totalTasks === 0) {
      return {
        content: JSON.stringify({
          summary:
            'Khong co task trong pham vi project/sprint duoc chon, nen chua du du lieu de danh gia tien do.',
          riskLevel: 'MEDIUM',
          findings: [
            {
              title: 'Thieu du lieu dau vao',
              detail: 'Khong tim thay task nao de phan tich.',
              severity: 'MEDIUM',
            },
          ],
          actions: [
            {
              title: 'Kiem tra projectId/sprintId',
              owner: 'PM',
              deadline: new Date(Date.now() + 1 * 86400000).toISOString().slice(0, 10),
              reason: 'Dam bao truy van dung pham vi project/sprint.',
            },
            {
              title: 'Dong bo hoac tao task truoc khi danh gia',
              owner: 'DEV',
              deadline: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
              reason: 'Can co du lieu task moi co the phan tich tien do.',
            },
          ],
        }),
        provider: 'mock',
        model: 'rule-seeded-mock-v1',
        inputTokens: 0,
        outputTokens: 0,
      };
    }

    const mockPayload = {
      summary:
        `Tong ${metrics.totalTasks} task, da hoan thanh ${metrics.doneTasks}, con dang mo ${openTasks}, qua han ${metrics.overdueTasks}.`,
      riskLevel,
      findings: [
        {
          title: 'Tinh trang task qua han',
          detail: `${metrics.overdueTasks} task da qua han can duoc uu tien xu ly.`,
          severity: metrics.overdueTasks > 0 ? 'HIGH' : 'LOW',
        },
        {
          title: 'Khoi luong task uu tien cao dang mo',
          detail: `Co ${metrics.highPriorityOpenTasks} task HIGH/CRITICAL chua hoan thanh.`,
          severity: metrics.highPriorityOpenTasks >= 3 ? 'HIGH' : 'MEDIUM',
        },
      ],
      actions: [
        {
          title: 'To chuc review sprint giua ky',
          owner: 'PM',
          deadline: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
          reason: 'Can uu tien giai quyet task nghen va can bang nguon luc.',
        },
        {
          title: 'Chot owner cho tung task qua han',
          owner: 'DEV',
          deadline: new Date(Date.now() + 1 * 86400000).toISOString().slice(0, 10),
          reason: 'Dam bao moi task qua han co nguoi phu trach ro rang.',
        },
      ],
    };

    return {
      content: JSON.stringify(mockPayload),
      provider: 'mock',
      model: 'rule-seeded-mock-v1',
      inputTokens: 0,
      outputTokens: 0,
    };
  }
}
