import { AppDataSource } from "../config/database";
import { Sprint, SprintStatus } from "../models/sprint.model";
import { Task, TaskStatus } from "../models/task.model";
import { TaskHistory, TaskHistoryField } from "../models/task-history.model";

export interface TaskTimelineInfo {
  id: number;
  title: string;
  status: TaskStatus;
  assigned_to: number | null;
  assigned_name?: string;
  due_date: string | null;
  created_at: Date;
  updated_at: Date;
  description?: string | null;
  priority?: string;
  start_date?: string;
  percentage_complete?: number;
}

export interface CriticalPathTask {
  id: number;
  title: string;
  duration_days: number;
  start_date?: string;
  due_date?: string;
  slack_days: number;
  is_critical: boolean;
}

export class TimelineService {
  private sprintRepo = AppDataSource.getRepository(Sprint);
  private taskRepo = AppDataSource.getRepository(Task);
  private taskHistoryRepo = AppDataSource.getRepository(TaskHistory);

  /**
   * Get all tasks for a sprint with timeline info
   */
  async getSprintTimeline(sprintId: number) {
    const sprint = await this.sprintRepo.findOne({
      where: { id: sprintId },
    });

    if (!sprint) throw new Error("Sprint not found");

    const tasks = await this.taskRepo.find({
      where: { sprint_id: sprintId },
      relations: ["assignee"],
    });

    // Calculate progress for each task
    const timelineTasks: TaskTimelineInfo[] = tasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      assigned_to: task.assigned_to,
      assigned_name: task.assignee?.full_name,
      due_date: task.due_date,
      created_at: task.created_at,
      updated_at: task.updated_at,
      description: task.description,
      percentage_complete: this.calculateTaskProgress(task),
    }));

    return {
      sprint_id: sprintId,
      sprint_name: sprint.name,
      sprint_start: sprint.start_date,
      sprint_end: sprint.end_date,
      tasks: timelineTasks,
    };
  }

  /**
   * Calculate task progress percentage
   */
  private calculateTaskProgress(task: Task): number {
    switch (task.status) {
      case TaskStatus.NOT_STARTED:
        return 0;
      case TaskStatus.IN_PROGRESS:
        return 40;
      case TaskStatus.IN_CODE_REVIEW:
        return 70;
      case TaskStatus.IN_TEST:
        return 85;
      case TaskStatus.READY_FOR_DEMO:
        return 95;
      case TaskStatus.DONE:
        return 100;
      default:
        return 0;
    }
  }

  /**
   * Get timeline history for a specific task
   * Shows how the task progressed over time
   */
  async getTaskTimelineHistory(taskId: number) {
    const task = await this.taskRepo.findOne({
      where: { id: taskId },
      relations: ["assignee"],
    });

    if (!task) throw new Error("Task not found");

    // Get all status changes from history
    const histories = await this.taskHistoryRepo.find({
      where: { task_id: taskId },
      order: { changed_at: "ASC" },
    });

    const timelineEvents = histories
      .filter((h) => h.field_name === TaskHistoryField.STATUS)
      .map((h) => ({
        date: h.changed_at,
        old_status: h.old_value,
        new_status: h.new_value,
        changed_by: h.changed_by,
      }));

    return {
      task_id: taskId,
      task_title: task.title,
      created_at: task.created_at,
      updated_at: task.updated_at,
      current_status: task.status,
      progress_percentage: this.calculateTaskProgress(task),
      timeline_events: timelineEvents,
    };
  }

  /**
   * Calculate critical path (tasks that impact sprint completion)
   * Simple implementation: longest sequence of dependent tasks
   */
  async calculateCriticalPath(sprintId: number) {
    const tasks = await this.taskRepo.find({
      where: { sprint_id: sprintId },
      relations: ["assignee", "taskHistory"],
      order: { due_date: "ASC" },
    });

    if (tasks.length === 0) {
      return {
        sprint_id: sprintId,
        critical_path: [],
        total_duration: 0,
      };
    }

    // Simple heuristic: high priority + approaching due date = critical
    const criticalTasks = tasks
      .filter(
        (t) =>
          t.priority === "CRITICAL" ||
          t.priority === "HIGH" ||
          (t.due_date &&
            new Date(t.due_date) <= new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))
      )
      .filter((t) => t.status !== TaskStatus.DONE)
      .sort((a, b) => {
        // Sort by due date, then by priority
        if (a.due_date && b.due_date) {
          return (
            new Date(a.due_date).getTime() - new Date(b.due_date).getTime()
          );
        }
        return 0;
      });

    const criticalTasksInfo: CriticalPathTask[] = criticalTasks.map((task) => {
      const durationDays = task.due_date
        ? Math.ceil(
            (new Date(task.due_date).getTime() - new Date().getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : 0;

      return {
        id: task.id,
        title: task.title,
        duration_days: durationDays,
        due_date: task.due_date || undefined,
        slack_days: Math.max(0, durationDays),
        is_critical: durationDays <= 3 && task.status !== TaskStatus.DONE,
      };
    });

    return {
      sprint_id: sprintId,
      critical_path: criticalTasksInfo,
      total_duration: criticalTasksInfo.length,
      warning_count: criticalTasksInfo.filter((t) => t.is_critical).length,
    };
  }

  /**
   * Get tasks at risk of missing deadline
   */
  async getAtRiskTasks(sprintId: number) {
    const tasks = await this.taskRepo.find({
      where: { sprint_id: sprintId },
      relations: ["assignee"],
    });

    const today = new Date();
    const atRiskTasks: any[] = [];

    for (const task of tasks) {
      if (task.status === TaskStatus.DONE) continue;

      const daysRemaining = task.due_date
        ? Math.ceil(
            (new Date(task.due_date).getTime() - today.getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : null;

      // Task is at risk if:
      // 1. Due date is in next 3 days and not done
      // 2. Overdue and not done
      if (daysRemaining !== null && daysRemaining <= 3) {
        atRiskTasks.push({
          id: task.id,
          title: task.title,
          status: task.status,
          assigned_to: task.assignee?.full_name,
          due_date: task.due_date,
          days_remaining: daysRemaining,
          is_overdue: daysRemaining < 0,
          risk_level:
            daysRemaining < 0
              ? "CRITICAL"
              : daysRemaining === 0
                ? "HIGH"
                : "MEDIUM",
        });
      }
    }

    return {
      sprint_id: sprintId,
      at_risk_count: atRiskTasks.length,
      at_risk_tasks: atRiskTasks,
    };
  }

  /**
   * Get timeline statistics
   */
  async getTimelineStats(sprintId: number) {
    const sprint = await this.sprintRepo.findOne({
      where: { id: sprintId },
    });

    if (!sprint) throw new Error("Sprint not found");

    const tasks = await this.taskRepo.find({
      where: { sprint_id: sprintId },
    });

    const completedTasks = tasks.filter((t) => t.status === TaskStatus.DONE);
    const inProgressTasks = tasks.filter((t) => t.status === TaskStatus.IN_PROGRESS);
    const atRiskTasks = await this.getAtRiskTasks(sprintId);

    const sprintEndDate = new Date(sprint.end_date);
    const today = new Date();
    const daysRemaining = Math.ceil(
      (sprintEndDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );

    return {
      sprint_id: sprintId,
      total_tasks: tasks.length,
      completed_tasks: completedTasks.length,
      in_progress_tasks: inProgressTasks.length,
      remaining_tasks: tasks.length - completedTasks.length,
      at_risk_tasks: atRiskTasks.at_risk_count,
      completion_percentage: Math.round(
        (completedTasks.length / Math.max(tasks.length, 1)) * 100
      ),
      days_remaining: Math.max(0, daysRemaining),
      sprint_end_date: sprint.end_date,
    };
  }
}
