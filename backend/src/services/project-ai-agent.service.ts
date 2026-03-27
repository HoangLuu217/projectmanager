import { AppDataSource } from '../config/database';
import { Project } from '../models/project.model';
import { ProjectMember } from '../models/project-member.model';
import { Sprint } from '../models/sprint.model';
import { Task, TaskPriority, TaskStatus } from '../models/task.model';
import { createAgentProvider } from '../ai-agent/provider.factory';
import {
  buildProjectAgentSystemPrompt,
  buildProjectAgentUserPrompt,
  buildProjectChatSystemPrompt,
  buildProjectChatUserPrompt,
} from '../ai-agent/prompt-builder';
import { AgentRiskLevel, ProjectAgentMetrics, ProjectAgentResult } from '../ai-agent/types';

type AnalyzeProjectInput = {
  projectId: number;
  sprintId?: number;
};

type ChatProjectInput = {
  projectId: number;
  sprintId?: number;
  message: string;
  userId: number;
};

type LoadedProjectContext = {
  projectName: string;
  sprintName: string | null;
  tasks: Task[];
  members: { id: number; name: string; role: string }[];
  metrics: ProjectAgentMetrics;
};

type ParsedAgentPayload = {
  summary?: string;
  riskLevel?: AgentRiskLevel;
  findings?: Array<{ title?: string; detail?: string; severity?: AgentRiskLevel }>;
  actions?: Array<{ title?: string; owner?: 'PM' | 'DEV' | 'QA'; deadline?: string; reason?: string }>;
};

const clampRisk = (risk: string | undefined): AgentRiskLevel => {
  if (risk === 'HIGH' || risk === 'MEDIUM' || risk === 'LOW') {
    return risk;
  }
  return 'MEDIUM';
};

export class ProjectAIAgentService {
  private readonly projectRepo = AppDataSource.getRepository(Project);
  private readonly sprintRepo = AppDataSource.getRepository(Sprint);
  private readonly taskRepo = AppDataSource.getRepository(Task);
  private readonly projectMemberRepo = AppDataSource.getRepository(ProjectMember);

  async analyzeProject(input: AnalyzeProjectInput): Promise<ProjectAgentResult> {
    const context = await this.loadProjectContext(input.projectId, input.sprintId);

    const taskSnapshots = context.tasks.slice(0, 40).map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.due_date,
    }));

    const systemPrompt = buildProjectAgentSystemPrompt();
    const userPrompt = buildProjectAgentUserPrompt(context.projectName, context.sprintName, context.metrics, taskSnapshots);

    try {
      const provider = createAgentProvider();
      const aiResp = await provider.analyze(systemPrompt, userPrompt, { responseType: 'json', temperature: 0.2 });
      const parsed = this.parseAIResponse(aiResp.content);

      return {
        summary: parsed.summary || this.buildFallbackSummary(context.metrics),
        riskLevel: clampRisk(parsed.riskLevel),
        findings: (parsed.findings || []).slice(0, 6).map((f) => ({
          title: f.title || 'Can luu y tien do',
          detail: f.detail || 'Can bo sung thong tin chi tiet.',
          severity: clampRisk(f.severity),
        })),
        actions: (parsed.actions || []).slice(0, 6).map((a) => ({
          title: a.title || 'Cap nhat ke hoach sprint',
          owner: a.owner === 'PM' || a.owner === 'DEV' || a.owner === 'QA' ? a.owner : 'PM',
          deadline: this.normalizeDate(a.deadline),
          reason: a.reason || 'Can giam rui ro tien do trong sprint hien tai.',
        })),
        metrics: context.metrics,
        provider: aiResp.provider,
        model: aiResp.model,
      };
    } catch {
      return this.buildHeuristicResult(context.metrics);
    }
  }

  async chatProject(input: ChatProjectInput): Promise<{ answer: string; provider: string; model: string; metrics: ProjectAgentMetrics }> {
    const trimmed = input.message.trim();
    if (!trimmed) {
      throw new Error('message is required');
    }

    const context = await this.loadProjectContext(input.projectId, input.sprintId);
    const recentTasks = context.tasks.slice(0, 20).map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.due_date,
    }));

    let enhancedMessage = trimmed;
    if (context.members.length > 0) {
       const memberStrs = context.members.map(m => `- ID: ${m.id}, Name: ${m.name} (${m.role})`).join('\n');
       enhancedMessage += `\n\n[System Info - Project Members for context]:\n${memberStrs}`;
    }

    const systemPrompt = buildProjectChatSystemPrompt();
    const userPrompt = buildProjectChatUserPrompt(
      context.projectName,
      context.sprintName,
      context.metrics,
      recentTasks,
      enhancedMessage,
    );

    try {
      const tools = [
        {
          type: 'function',
          function: {
            name: 'create_task',
            description: 'Tạo một task mới trong dự án. Chỉ gọi khi người dùng yêu cầu tạo task mới.',
            parameters: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'Tiêu đề của task' },
                description: { type: 'string', description: 'Mô tả chi tiết task' },
                assignee_id: { type: 'number', description: 'ID của người được giao task. Tham khảo [System Info - Project Members] để lấy ID nếu người dùng nhắc tên.' },
                priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], description: 'Độ ưu tiên' },
              },
              required: ['title']
            }
          }
        }
      ];

      const provider = createAgentProvider();
      const aiResp = await provider.analyze(systemPrompt, userPrompt, { responseType: 'text', temperature: 0.3, tools });
      
      let finalAnswer = aiResp.content;

      if (aiResp.toolCalls && aiResp.toolCalls.length > 0) {
        for (const tc of aiResp.toolCalls) {
          if (tc.name === 'create_task') {
            try {
              const args = JSON.parse(tc.arguments);
              const newTask = this.taskRepo.create({
                title: args.title,
                description: args.description || '',
                project_id: input.projectId,
                sprint_id: input.sprintId || null,
                assigned_to: args.assignee_id || null,
                priority: args.priority || TaskPriority.MEDIUM,
                status: TaskStatus.NOT_STARTED,
                created_by: input.userId
              });
              await this.taskRepo.save(newTask);
              
              const notice = `✅ Đã tự động tạo Task: "${args.title}" thành công.`;
              finalAnswer = finalAnswer ? finalAnswer + '\n\n' + notice : notice;
            } catch (err) {
              console.error('Failed to execute tool create_task', err);
            }
          }
        }
      }

      return {
        answer: finalAnswer || 'Mình đã thực hiện yêu cầu của bạn.',
        provider: aiResp.provider,
        model: aiResp.model,
        metrics: context.metrics,
      };
    } catch (err: any) {
      console.error('=== LỖI KHI GỌI AI:', err?.response?.data || err?.message || err);
      return {
        answer: `Theo du lieu hien tai, du an co ${context.metrics.overdueTasks} task qua han va ${context.metrics.highPriorityOpenTasks} task uu tien cao chua xong. Ban nen uu tien xu ly task qua han truoc, sau do chot danh sach task CRITICAL can dong trong sprint nay.`,
        provider: 'heuristic-fallback',
        model: 'local-rules-v1',
        metrics: context.metrics,
      };
    }
  }

  private async loadProjectContext(projectId: number, sprintId?: number): Promise<LoadedProjectContext> {
    const project = await this.projectRepo.findOne({ where: { id: projectId } });
    if (!project) {
      throw new Error('Project not found');
    }

    let sprintName: string | null = null;
    if (sprintId) {
      const sprint = await this.sprintRepo.findOne({ where: { id: sprintId, project_id: projectId } });
      if (!sprint) {
        throw new Error('Sprint not found in project');
      }
      sprintName = sprint.name;
    }

    const where = sprintId ? { project_id: projectId, sprint_id: sprintId } : { project_id: projectId };
    const tasks = await this.taskRepo.find({ where, order: { updated_at: 'DESC' } });
    const metrics = this.buildMetrics(tasks);

    const membersRaw = await this.projectMemberRepo.find({
      where: { projectId: projectId },
      relations: ['user']
    });

    const members = membersRaw.map((m) => ({
      id: m.userId,
      name: m.user.full_name,
      role: m.role
    }));

    return {
      projectName: project.name,
      sprintName,
      tasks,
      members,
      metrics,
    };
  }

  private buildMetrics(tasks: Task[]): ProjectAgentMetrics {
    const today = new Date();

    const doneTasks = tasks.filter((t) => t.status === TaskStatus.DONE).length;
    const inProgressTasks = tasks.filter((t) => t.status === TaskStatus.IN_PROGRESS || t.status === TaskStatus.IN_CODE_REVIEW || t.status === TaskStatus.IN_TEST).length;
    const overdueTasks = tasks.filter((t) => {
      if (!t.due_date || t.status === TaskStatus.DONE) {
        return false;
      }
      const due = new Date(t.due_date);
      return due < today;
    }).length;
    const highPriorityOpenTasks = tasks.filter((t) => {
      const isHigh = t.priority === TaskPriority.HIGH || t.priority === TaskPriority.CRITICAL;
      const isOpen = t.status !== TaskStatus.DONE;
      return isHigh && isOpen;
    }).length;

    return {
      totalTasks: tasks.length,
      doneTasks,
      inProgressTasks,
      overdueTasks,
      highPriorityOpenTasks,
    };
  }

  private parseAIResponse(raw: string): ParsedAgentPayload {
    let clean = raw.trim();
    if (clean.startsWith('```')) {
      const firstBreak = clean.indexOf('\n');
      if (firstBreak !== -1) {
        clean = clean.slice(firstBreak + 1);
      }
      const fencePos = clean.lastIndexOf('```');
      if (fencePos !== -1) {
        clean = clean.slice(0, fencePos);
      }
      clean = clean.trim();
    }

    return JSON.parse(clean) as ParsedAgentPayload;
  }

  private normalizeDate(value: string | undefined): string {
    if (!value) {
      return new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    }
    return parsed.toISOString().slice(0, 10);
  }

  private buildFallbackSummary(metrics: ProjectAgentMetrics): string {
    return `Du an hien co ${metrics.totalTasks} task, trong do ${metrics.doneTasks} task da hoan thanh va ${metrics.overdueTasks} task qua han.`;
  }

  private buildHeuristicResult(metrics: ProjectAgentMetrics): ProjectAgentResult {
    const totalOpen = Math.max(metrics.totalTasks - metrics.doneTasks, 0);
    const riskLevel: AgentRiskLevel = metrics.overdueTasks > 0 || metrics.highPriorityOpenTasks >= 3
      ? 'HIGH'
      : totalOpen > metrics.doneTasks
        ? 'MEDIUM'
        : 'LOW';

    const findings = [
      {
        title: 'Tong quan khoi luong dang mo',
        detail: `Con ${totalOpen} task chua hoan thanh tren tong ${metrics.totalTasks} task.`,
        severity: totalOpen > metrics.doneTasks ? 'MEDIUM' : 'LOW' as AgentRiskLevel,
      },
      {
        title: 'Tinh trang qua han',
        detail: `${metrics.overdueTasks} task dang qua han va can uu tien xu ly.`,
        severity: metrics.overdueTasks > 0 ? 'HIGH' : 'LOW' as AgentRiskLevel,
      },
    ];

    const actions = [
      {
        title: 'Review task qua han va chot owner',
        owner: 'PM' as const,
        deadline: new Date(Date.now() + 1 * 86400000).toISOString().slice(0, 10),
        reason: 'Giam nguy co vo sprint do task bi tre.',
      },
      {
        title: 'Uu tien task HIGH/CRITICAL dang mo',
        owner: 'DEV' as const,
        deadline: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        reason: 'Dam bao cac hang muc quan trong duoc xu ly truoc.',
      },
    ];

    return {
      summary: this.buildFallbackSummary(metrics),
      riskLevel,
      findings,
      actions,
      metrics,
      provider: 'heuristic-fallback',
      model: 'local-rules-v1',
    };
  }
}
