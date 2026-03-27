import { ProjectAgentMetrics } from './types';

type TaskSnapshot = {
  id: number;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
};

export const buildProjectAgentSystemPrompt = () => {
  return [
    'Ban la PM assistant cho du an phan mem.',
    'Nhiem vu: danh gia rui ro tien do cua sprint/du an dua tren du lieu task.',
    'Chi duoc tra ve JSON object theo dung schema duoi day, khong them markdown:',
    '{',
    '  "summary": "string",',
    '  "riskLevel": "LOW|MEDIUM|HIGH",',
    '  "findings": [{ "title": "string", "detail": "string", "severity": "LOW|MEDIUM|HIGH" }],',
    '  "actions": [{ "title": "string", "owner": "PM|DEV|QA", "deadline": "YYYY-MM-DD", "reason": "string" }]',
    '}',
    'Su dung tieng Viet, ngan gon, tap trung vao hanh dong.',
  ].join('\n');
};

export const buildProjectChatSystemPrompt = () => {
  return [
    'Ban la tro ly du an phan mem cho PM/Tech Lead.',
    'Tra loi tu nhien bang tieng Viet, ro rang, thuc te, uu tien giai phap hanh dong.',
    'Neu thong tin chua du, hay noi ro gia dinh dang su dung.',
    'Khong can tra JSON, chi tra loi text de nguoi dung de doc.',
  ].join('\n');
};

export const buildProjectChatUserPrompt = (
  projectName: string,
  sprintName: string | null,
  metrics: ProjectAgentMetrics,
  recentTasks: TaskSnapshot[],
  message: string,
) => {
  return [
    `Context project: ${projectName}`,
    `Context sprint: ${sprintName || 'khong chi dinh'}`,
    `Metrics: ${JSON.stringify(metrics)}`,
    `Recent tasks: ${JSON.stringify(recentTasks)}`,
    `Cau hoi nguoi dung: ${message}`,
  ].join('\n\n');
};

export const buildProjectAgentUserPrompt = (
  projectName: string,
  sprintName: string | null,
  metrics: ProjectAgentMetrics,
  tasks: TaskSnapshot[],
) => {
  return JSON.stringify(
    {
      projectName,
      sprintName,
      metrics,
      tasks,
      guidance: [
        'Neu overdueTasks > 0 thi uu tien hanh dong xu ly qua han.',
        'Neu highPriorityOpenTasks cao thi canh bao nguy co tran han sprint.',
        'Neu doneTasks/tong so task thap, riskLevel khong duoc de LOW.',
      ],
    },
    null,
    2,
  );
};
