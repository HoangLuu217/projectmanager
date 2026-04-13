import { AppDataSource } from "../config/database";
import { Sprint, SprintStatus } from "../models/sprint.model";
import { Task, TaskStatus } from "../models/task.model";
import { User } from "../models/user.model";
import { MoreThanOrEqual, LessThanOrEqual, In } from "typeorm";

export class AnalyticsService {
  private sprintRepo = AppDataSource.getRepository(Sprint);
  private taskRepo = AppDataSource.getRepository(Task);
  private userRepo = AppDataSource.getRepository(User);

  /**
   * Calculate burndown chart data
   * Returns daily actual vs ideal burndown for a sprint
   */
  async calculateBurndownData(sprintId: number) {
    const sprint = await this.sprintRepo.findOne({ where: { id: sprintId } });
    if (!sprint) throw new Error("Sprint not found");

    const tasks = await this.taskRepo.find({
      where: { sprint_id: sprintId },
      relations: ["taskHistory"],
    });

    // Calculate total story points or task count
    const totalTasks = tasks.length;
    if (totalTasks === 0) {
      return {
        sprint_id: sprintId,
        total_tasks: 0,
        data: [],
      };
    }

    const startDate = new Date(sprint.start_date);
    const endDate = new Date(sprint.end_date);
    const sprintDays = Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    );

    const burndownData: any[] = [];

    // Generate daily data points
    for (let day = 0; day <= sprintDays; day++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + day);

      // Count tasks completed by this date
      const completedTasksByDate = tasks.filter((task) => {
        const completedDate = task.updated_at;
        return (
          task.status === TaskStatus.DONE &&
          completedDate <= currentDate
        );
      }).length;

      const remainingTasks = totalTasks - completedTasksByDate;

      // Calculate ideal burndown (linear)
      const idealRemaining = Math.max(0, totalTasks - (totalTasks / sprintDays) * day);

      burndownData.push({
        day,
        date: currentDate.toISOString().split("T")[0],
        remaining: remainingTasks,
        ideal: Math.round(idealRemaining * 100) / 100,
        completed: completedTasksByDate,
      });
    }

    return {
      sprint_id: sprintId,
      total_tasks: totalTasks,
      sprint_days: sprintDays,
      data: burndownData,
    };
  }

  /**
   * Calculate team workload distribution
   */
  async calculateTeamWorkload(sprintId: number) {
    const tasks = await this.taskRepo.find({
      where: { sprint_id: sprintId },
      relations: ["assignee"],
    });

    const workloadMap = new Map<
      number,
      {
        user_id: number;
        user_name: string;
        total: number;
        not_started: number;
        in_progress: number;
        in_code_review: number;
        in_test: number;
        ready_for_demo: number;
        done: number;
      }
    >();

    tasks.forEach((task) => {
      const userId = task.assigned_to || 0;
      const userName = task.assignee?.full_name || "Unassigned";

      if (!workloadMap.has(userId)) {
        workloadMap.set(userId, {
          user_id: userId,
          user_name: userName,
          total: 0,
          not_started: 0,
          in_progress: 0,
          in_code_review: 0,
          in_test: 0,
          ready_for_demo: 0,
          done: 0,
        });
      }

      const workload = workloadMap.get(userId)!;
      workload.total++;

      switch (task.status) {
        case TaskStatus.NOT_STARTED:
          workload.not_started++;
          break;
        case TaskStatus.IN_PROGRESS:
          workload.in_progress++;
          break;
        case TaskStatus.IN_CODE_REVIEW:
          workload.in_code_review++;
          break;
        case TaskStatus.IN_TEST:
          workload.in_test++;
          break;
        case TaskStatus.READY_FOR_DEMO:
          workload.ready_for_demo++;
          break;
        case TaskStatus.DONE:
          workload.done++;
          break;
      }
    });

    return {
      sprint_id: sprintId,
      workload: Array.from(workloadMap.values()),
      total_tasks: tasks.length,
    };
  }

  /**
   * Calculate task status overview
   */
  async calculateTaskStatusBreakdown(sprintId: number) {
    const tasks = await this.taskRepo.find({
      where: { sprint_id: sprintId },
    });

    const breakdown = {
      total: tasks.length,
      not_started: tasks.filter((t) => t.status === TaskStatus.NOT_STARTED)
        .length,
      in_progress: tasks.filter((t) => t.status === TaskStatus.IN_PROGRESS)
        .length,
      in_code_review: tasks.filter((t) => t.status === TaskStatus.IN_CODE_REVIEW)
        .length,
      in_test: tasks.filter((t) => t.status === TaskStatus.IN_TEST).length,
      ready_for_demo: tasks.filter((t) => t.status === TaskStatus.READY_FOR_DEMO)
        .length,
      done: tasks.filter((t) => t.status === TaskStatus.DONE).length,
    };

    return {
      sprint_id: sprintId,
      breakdown,
    };
  }

  /**
   * Calculate sprint velocity history
   */
  async calculateSprintVelocity(projectId: number, lastNSprints: number = 5) {
    const sprints = await this.sprintRepo.find({
      where: {
        project_id: projectId,
        status: SprintStatus.COMPLETED,
      },
      order: { end_date: "DESC" },
      take: lastNSprints,
    });

    const velocities = await Promise.all(
      sprints.map(async (sprint) => {
        const tasks = await this.taskRepo.find({
          where: {
            sprint_id: sprint.id,
            status: TaskStatus.DONE,
          },
        });

        return {
          sprint_id: sprint.id,
          sprint_name: sprint.name,
          end_date: sprint.end_date,
          completed_tasks: tasks.length,
          velocity: tasks.length, // Could be story points if added to Task model
        };
      })
    );

    return {
      project_id: projectId,
      velocities: velocities.reverse(), // Show chronologically
      average_velocity:
        velocities.length > 0
          ? Math.round(
              (velocities.reduce((sum, v) => sum + v.velocity, 0) /
                velocities.length) *
                100
            ) / 100
          : 0,
    };
  }

  /**
   * Calculate risk factors for a sprint
   */
  async calculateRiskFactors(sprintId: number) {
    const sprint = await this.sprintRepo.findOne({ where: { id: sprintId } });
    if (!sprint) throw new Error("Sprint not found");

    const tasks = await this.taskRepo.find({
      where: { sprint_id: sprintId },
      relations: ["assignee"],
    });

    const risks: any[] = [];

    // Check for overdue tasks
    const today = new Date().toISOString().split("T")[0];
    const overdueTasks = tasks.filter(
      (t) =>
        t.due_date &&
        t.due_date < today &&
        t.status !== TaskStatus.DONE
    );

    if (overdueTasks.length > 0) {
      risks.push({
        type: "OVERDUE_TASKS",
        severity: overdueTasks.length > 3 ? "HIGH" : "MEDIUM",
        count: overdueTasks.length,
        message: `${overdueTasks.length} tasks are overdue`,
        details: overdueTasks.map((t) => ({
          id: t.id,
          title: t.title,
          due_date: t.due_date,
          assigned_to: t.assignee?.full_name || "Unassigned",
        })),
      });
    }

    // Check for unassigned tasks
    const unassignedTasks = tasks.filter(
      (t) =>
        !t.assigned_to &&
        t.status !== TaskStatus.DONE &&
        t.status !== TaskStatus.READY_FOR_DEMO
    );

    if (unassignedTasks.length > 0) {
      risks.push({
        type: "UNASSIGNED_TASKS",
        severity: unassignedTasks.length > 5 ? "HIGH" : "MEDIUM",
        count: unassignedTasks.length,
        message: `${unassignedTasks.length} tasks are unassigned`,
        details: unassignedTasks.map((t) => ({
          id: t.id,
          title: t.title,
        })),
      });
    }

    // Check for overloaded team members
    const workload = await this.calculateTeamWorkload(sprintId);
    const avgTasks = workload.total_tasks / Math.max(workload.workload.length, 1);
    const overloadedMembers = workload.workload.filter(
      (w) => w.total > avgTasks * 1.5 && w.not_started + w.in_progress > 3
    );

    if (overloadedMembers.length > 0) {
      risks.push({
        type: "OVERLOADED_MEMBERS",
        severity: "MEDIUM",
        count: overloadedMembers.length,
        message: `${overloadedMembers.length} team members are overloaded`,
        details: overloadedMembers.map((m) => ({
          user_id: m.user_id,
          user_name: m.user_name,
          task_count: m.total,
          average: Math.round(avgTasks),
        })),
      });
    }

    // Check sprint completion likelihood
    const completionPercentage =
      Math.round(
        (tasks.filter((t) => t.status === TaskStatus.DONE).length /
          Math.max(tasks.length, 1)) *
          100
      ) * 100 / 100;

    const daysRemaining = Math.ceil(
      (new Date(sprint.end_date).getTime() - new Date().getTime()) /
        (1000 * 60 * 60 * 24)
    );

    if (daysRemaining > 0 && completionPercentage < 50) {
      risks.push({
        type: "LOW_COMPLETION_RATE",
        severity: daysRemaining < 5 ? "HIGH" : "MEDIUM",
        completion_percentage: completionPercentage,
        days_remaining: daysRemaining,
        message: `Only ${completionPercentage}% completed with ${daysRemaining} days left`,
      });
    }

    return {
      sprint_id: sprintId,
      risk_level: risks.length > 2 ? "HIGH" : risks.length > 0 ? "MEDIUM" : "LOW",
      total_risks: risks.length,
      risks,
    };
  }

  /**
   * Get sprint dashboard summary
   */
  async getSprintDashboardSummary(sprintId: number) {
    const [burndown, workload, breakdown, risks] = await Promise.all([
      this.calculateBurndownData(sprintId),
      this.calculateTeamWorkload(sprintId),
      this.calculateTaskStatusBreakdown(sprintId),
      this.calculateRiskFactors(sprintId),
    ]);

    return {
      sprint_id: sprintId,
      burndown,
      workload,
      breakdown,
      risks,
    };
  }
}
