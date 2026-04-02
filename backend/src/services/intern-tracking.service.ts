import { AppDataSource } from '../config/database';
import { In } from 'typeorm';
import { Team } from '../models/team.model';
import { TeamMember, TeamMemberStatus } from '../models/team-member.model';
import { TaskHistory, TaskHistoryField } from '../models/task-history.model';
import { Task, TaskStatus } from '../models/task.model';
import { ProjectMember, ProjectRole } from '../models/project-member.model';

type TrendBy = 'week' | 'month';

type InternTrackingOptions = {
  from?: Date;
  to?: Date;
  trendBy?: TrendBy;
};

type InternMetrics = {
  update_count: number;
  status_change_count: number;
  done_transition_count: number;
  assigned_task_count: number;
  done_task_count: number;
  in_progress_task_count: number;
  delayed_task_count: number;
  stuck_task_count: number;
  status_backtrack_count: number;
  no_update_days: number;
  on_time_completion_rate_percent: number;
  avg_completion_time_hours: number;
  status_change_frequency_per_day: number;
  contribution_rate_percent: number;
  last_activity_at: string | null;
};

type InternTrackingUser = {
  id: number;
  full_name: string;
  email: string;
};

type InternReport = {
  user_id: number;
  intern: InternTrackingUser;
  metrics: InternMetrics;
  activity_timeline: Array<{
    task_id: number;
    task_title: string;
    field_name: string;
    old_value: string | null;
    new_value: string | null;
    changed_at: string;
  }>;
  alerts: string[];
};

type TrendPoint = {
  period_start: string;
  updates: number;
  status_changes: number;
  done_transitions: number;
  unique_contributors: number;
};

type TeamSummary = {
  update_count: number;
  status_change_count: number;
  done_transition_count: number;
  assigned_task_count: number;
  done_task_count: number;
  in_progress_task_count: number;
  delayed_task_count: number;
  on_time_completion_rate_percent: number;
  avg_completion_time_hours: number;
  active_interns: number;
};

type TeamInternPerformanceReport = {
  team_id: number;
  project_id: number;
  period: {
    from: string;
    to: string;
    trend_by: TrendBy;
  };
  summary: TeamSummary;
  mentors: Array<{ id: number; full_name: string; email: string; role: string }>;
  member_movements: Array<{
    user_id: number;
    full_name: string;
    email: string;
    action: 'JOIN' | 'LEAVE';
    occurred_at: string;
  }>;
  leaderboard: InternReport[];
  trend: TrendPoint[];
  team_alerts: string[];
};

export class InternTrackingService {
  private teamRepository = AppDataSource.getRepository(Team);
  private teamMemberRepository = AppDataSource.getRepository(TeamMember);
  private taskHistoryRepository = AppDataSource.getRepository(TaskHistory);
  private taskRepository = AppDataSource.getRepository(Task);
  private projectMemberRepository = AppDataSource.getRepository(ProjectMember);

  async ensureOwnerAccess(teamId: number, requesterId: number): Promise<void> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    const membership = await this.projectMemberRepository.findOne({
      where: {
        projectId: team.project_id,
        userId: requesterId,
      },
    });

    const canView = Boolean(
      membership &&
      (membership.role === ProjectRole.OWNER || membership.role === ProjectRole.MENTOR),
    );

    if (!canView) {
      throw new Error('Forbidden');
    }
  }

  private normalizeStatus(value: string | null): string {
    return (value ?? '').replace(/["']/g, '').trim().toUpperCase();
  }

  private getDefaultPeriod(): { from: Date; to: Date } {
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - 30);
    return { from, to };
  }

  private toIsoDate(value: Date): string {
    return value.toISOString().slice(0, 10);
  }

  private round(value: number, digits = 2): number {
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
  }

  private getWeekStart(date: Date): Date {
    const weekStart = new Date(date);
    const day = weekStart.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    weekStart.setUTCDate(weekStart.getUTCDate() + diff);
    weekStart.setUTCHours(0, 0, 0, 0);
    return weekStart;
  }

  private getMonthStart(date: Date): Date {
    const monthStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    return monthStart;
  }

  private getBucketKey(date: Date, trendBy: TrendBy): string {
    if (trendBy === 'month') {
      return this.toIsoDate(this.getMonthStart(date));
    }

    return this.toIsoDate(this.getWeekStart(date));
  }

  private getStatusRank(status: string | null): number {
    const normalized = this.normalizeStatus(status);
    const order: Record<string, number> = {
      NOT_STARTED: 1,
      IN_PROGRESS: 2,
      IN_CODE_REVIEW: 3,
      IN_TEST: 4,
      DONE: 5,
    };

    return order[normalized] ?? 0;
  }

  private getNoUpdateDays(lastActivity: Date | null, joinedAt: Date | null): number {
    const now = Date.now();

    // If user has no activity yet, count from joined date so new member starts at 0 day.
    if (!lastActivity) {
      if (!joinedAt) {
        return 0;
      }

      const diffFromJoin = now - joinedAt.getTime();
      return Math.max(0, Math.floor(diffFromJoin / (1000 * 60 * 60 * 24)));
    }

    const diff = now - lastActivity.getTime();
    return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
  }

  private isTaskDelayed(task: Task): boolean {
    if (!task.due_date) {
      return false;
    }

    const due = new Date(task.due_date);
    due.setHours(23, 59, 59, 999);

    return due.getTime() < Date.now() && task.status !== TaskStatus.DONE;
  }

  private getTaskLastStatusChangeAt(taskId: number, statusEvents: TaskHistory[]): Date | null {
    const events = statusEvents.filter((event) => event.task_id === taskId);
    if (events.length === 0) {
      return null;
    }

    return events[events.length - 1].changed_at;
  }

  private calculateAvgCompletionTimeHours(
    statusHistory: TaskHistory[],
    doneTransitionsByUser: Map<number, TaskHistory[]>,
  ): Map<number, number> {
    const eventsByTask = new Map<number, TaskHistory[]>();

    for (const item of statusHistory) {
      const list = eventsByTask.get(item.task_id) ?? [];
      list.push(item);
      eventsByTask.set(item.task_id, list);
    }

    for (const events of eventsByTask.values()) {
      events.sort((a, b) => a.changed_at.getTime() - b.changed_at.getTime());
    }

    const result = new Map<number, number>();

    for (const [userId, doneEvents] of doneTransitionsByUser.entries()) {
      let totalHours = 0;
      let completedCount = 0;

      for (const doneEvent of doneEvents) {
        const taskEvents = eventsByTask.get(doneEvent.task_id) ?? [];
        let startEvent: TaskHistory | null = null;

        for (const statusEvent of taskEvents) {
          if (statusEvent.changed_at.getTime() > doneEvent.changed_at.getTime()) {
            break;
          }

          const newStatus = this.normalizeStatus(statusEvent.new_value);
          if (newStatus === 'IN_PROGRESS') {
            startEvent = statusEvent;
          }
        }

        if (!startEvent) {
          continue;
        }

        const durationHours =
          (doneEvent.changed_at.getTime() - startEvent.changed_at.getTime()) / (1000 * 60 * 60);

        if (durationHours >= 0) {
          totalHours += durationHours;
          completedCount += 1;
        }
      }

      result.set(userId, completedCount > 0 ? this.round(totalHours / completedCount) : 0);
    }

    return result;
  }

  async getTeamInternPerformance(
    teamId: number,
    options: InternTrackingOptions = {},
  ): Promise<TeamInternPerformanceReport> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });

    if (!team) {
      throw new Error('Team not found');
    }

    const activeMembers = await this.teamMemberRepository.find({
      where: {
        team_id: teamId,
        status: TeamMemberStatus.ACTIVE,
      },
      relations: ['user'],
      order: { joined_at: 'ASC' },
    });

    const allTeamMembers = await this.teamMemberRepository.find({
      where: {
        team_id: teamId,
      },
      relations: ['user'],
      order: { joined_at: 'ASC' },
    });

    const memberMovements = allTeamMembers
      .flatMap((member) => {
        const fullName = member.user?.full_name ?? `User #${member.user_id}`;
        const email = member.user?.email ?? '';

        const events: Array<{
          user_id: number;
          full_name: string;
          email: string;
          action: 'JOIN' | 'LEAVE';
          occurred_at: string;
        }> = [
          {
            user_id: member.user_id,
            full_name: fullName,
            email,
            action: 'JOIN',
            occurred_at: member.joined_at.toISOString(),
          },
        ];

        if (member.left_at) {
          events.push({
            user_id: member.user_id,
            full_name: fullName,
            email,
            action: 'LEAVE',
            occurred_at: member.left_at.toISOString(),
          });
        }

        return events;
      })
      .sort((left, right) => (left.occurred_at < right.occurred_at ? 1 : -1));

    const { from: defaultFrom, to: defaultTo } = this.getDefaultPeriod();
    const from = options.from ?? defaultFrom;
    const to = options.to ?? defaultTo;
    const trendBy = options.trendBy ?? 'week';

    if (activeMembers.length === 0) {
      return {
        team_id: team.id,
        project_id: team.project_id,
        period: {
          from: this.toIsoDate(from),
          to: this.toIsoDate(to),
          trend_by: trendBy,
        },
        summary: {
          update_count: 0,
          status_change_count: 0,
          done_transition_count: 0,
          assigned_task_count: 0,
          done_task_count: 0,
          in_progress_task_count: 0,
          delayed_task_count: 0,
          on_time_completion_rate_percent: 0,
          avg_completion_time_hours: 0,
          active_interns: 0,
        },
        mentors: [],
        member_movements: memberMovements,
        leaderboard: [],
        trend: [],
        team_alerts: [],
      };
    }

    const userIds = activeMembers.map((item) => item.user_id);

    const memberWindowsByUser = new Map<number, Array<{ fromMs: number; toMs: number }>>();
    for (const member of allTeamMembers) {
      if (!userIds.includes(member.user_id)) {
        continue;
      }

      const fromMs = Math.max(member.joined_at.getTime(), from.getTime());
      const leftAtMs = member.left_at ? member.left_at.getTime() : to.getTime();
      const toMs = Math.min(leftAtMs, to.getTime());

      if (fromMs > toMs) {
        continue;
      }

      const windows = memberWindowsByUser.get(member.user_id) ?? [];
      windows.push({ fromMs, toMs });
      memberWindowsByUser.set(member.user_id, windows);
    }

    const isHistoryInMemberWindow = (item: TaskHistory): boolean => {
      const windows = memberWindowsByUser.get(item.changed_by) ?? [];
      if (windows.length === 0) {
        return false;
      }

      const ts = item.changed_at.getTime();
      return windows.some((window) => ts >= window.fromMs && ts <= window.toMs);
    };

    const mentors = await this.projectMemberRepository.find({
      where: {
        projectId: team.project_id,
        role: In([ProjectRole.OWNER, ProjectRole.MENTOR]),
      },
      relations: ['user'],
      order: { joinedAt: 'ASC' },
    });

    const assignedTasks = await this.taskRepository.find({
      where: {
        project_id: team.project_id,
        assigned_to: In(userIds),
      },
      order: {
        updated_at: 'DESC',
      },
    });

    const assignedTaskIds = assignedTasks.map((task) => task.id);

    const historyRaw = await this.taskHistoryRepository
      .createQueryBuilder('history')
      .innerJoin(Task, 'task', 'task.id = history.task_id')
      .where('task.project_id = :projectId', { projectId: team.project_id })
      .andWhere('history.changed_by IN (:...userIds)', { userIds })
      .andWhere('history.changed_at BETWEEN :from AND :to', {
        from: from.toISOString(),
        to: to.toISOString(),
      })
      .orderBy('history.changed_at', 'ASC')
      .getMany();

    const history = historyRaw.filter(isHistoryInMemberWindow);

    const statusHistoryForAssignedTasksRaw =
      assignedTaskIds.length > 0
        ? await this.taskHistoryRepository
            .createQueryBuilder('history')
            .where('history.task_id IN (:...taskIds)', { taskIds: assignedTaskIds })
            .andWhere('history.field_name = :statusField', { statusField: TaskHistoryField.STATUS })
            .andWhere('history.changed_by IN (:...userIds)', { userIds })
            .andWhere('history.changed_at BETWEEN :from AND :to', {
              from: from.toISOString(),
              to: to.toISOString(),
            })
            .orderBy('history.changed_at', 'ASC')
            .getMany()
        : [];

    const statusHistoryForAssignedTasks = statusHistoryForAssignedTasksRaw.filter(isHistoryInMemberWindow);

    const totalUpdates = history.length;
    const daysRange = Math.max(
      1,
      Math.ceil((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)),
    );

    const byUser = new Map<number, TaskHistory[]>();
    for (const item of history) {
      const list = byUser.get(item.changed_by) ?? [];
      list.push(item);
      byUser.set(item.changed_by, list);
    }

    const statusHistory = history.filter((item) => item.field_name === TaskHistoryField.STATUS);

    const doneTransitionsByUser = new Map<number, TaskHistory[]>();
    for (const item of statusHistory) {
      if (this.normalizeStatus(item.new_value) !== 'DONE') {
        continue;
      }

      const list = doneTransitionsByUser.get(item.changed_by) ?? [];
      list.push(item);
      doneTransitionsByUser.set(item.changed_by, list);
    }

    const avgCompletionByUser = this.calculateAvgCompletionTimeHours(
      statusHistoryForAssignedTasks,
      doneTransitionsByUser,
    );

    const tasksByUser = new Map<number, Task[]>();
    for (const task of assignedTasks) {
      if (!task.assigned_to) {
        continue;
      }

      const list = tasksByUser.get(task.assigned_to) ?? [];
      list.push(task);
      tasksByUser.set(task.assigned_to, list);
    }

    const statusEventsByTask = new Map<number, TaskHistory[]>();
    for (const event of statusHistoryForAssignedTasks) {
      const list = statusEventsByTask.get(event.task_id) ?? [];
      list.push(event);
      statusEventsByTask.set(event.task_id, list);
    }

    const taskMap = new Map<number, Task>();
    for (const task of assignedTasks) {
      taskMap.set(task.id, task);
    }

    const leaderboard: InternReport[] = activeMembers.map((member) => {
      const updates = byUser.get(member.user_id) ?? [];
      const statusChanges = updates.filter((item) => item.field_name === TaskHistoryField.STATUS);
      const doneTransitions = doneTransitionsByUser.get(member.user_id) ?? [];
      const lastActivity = updates.length > 0 ? updates[updates.length - 1].changed_at : null;
      const userTasks = tasksByUser.get(member.user_id) ?? [];
      const doneTasks = userTasks.filter((task) => task.status === TaskStatus.DONE).length;
      const inProgressTasks = userTasks.filter(
        (task) => task.status === TaskStatus.IN_PROGRESS || task.status === TaskStatus.IN_CODE_REVIEW || task.status === TaskStatus.IN_TEST,
      ).length;
      const delayedTasks = userTasks.filter((task) => this.isTaskDelayed(task)).length;

      const doneTasksWithDueDate = userTasks.filter(
        (task) => task.status === TaskStatus.DONE && Boolean(task.due_date),
      );

      const doneOnTime = doneTasksWithDueDate.filter((task) => {
        if (!task.due_date) {
          return true;
        }

        const due = new Date(task.due_date);
        due.setHours(23, 59, 59, 999);
        return task.updated_at.getTime() <= due.getTime();
      }).length;

      const onTimeCompletionRatePercent =
        doneTasksWithDueDate.length > 0
          ? this.round((doneOnTime / doneTasksWithDueDate.length) * 100)
          : 0;

      const statusBacktrackCount = statusChanges.reduce((count, item) => {
        const oldRank = this.getStatusRank(item.old_value);
        const newRank = this.getStatusRank(item.new_value);
        if (oldRank > 0 && newRank > 0 && newRank < oldRank) {
          return count + 1;
        }

        return count;
      }, 0);

      const stuckTasks = userTasks.filter((task) => {
        const normalized = this.normalizeStatus(task.status);
        if (normalized === 'DONE' || normalized === 'NOT_STARTED') {
          return false;
        }

        const taskStatusEvents = statusEventsByTask.get(task.id) ?? [];
        const lastStatusAt = taskStatusEvents.length > 0 ? taskStatusEvents[taskStatusEvents.length - 1].changed_at : null;
        const anchor = lastStatusAt ?? task.updated_at;
        const ageMs = Date.now() - anchor.getTime();
        return ageMs > 2 * 24 * 60 * 60 * 1000;
      }).length;

      const noUpdateDays = this.getNoUpdateDays(lastActivity, member.joined_at ?? null);

      const updateCount = updates.length;
      const statusChangeCount = statusChanges.length;
      const doneTransitionCount = doneTransitions.length;
      const contributionRatePercent =
        totalUpdates > 0 ? this.round((updateCount / totalUpdates) * 100) : 0;
      const statusChangeFrequency = this.round(statusChangeCount / daysRange);
      const avgCompletionTimeHours = avgCompletionByUser.get(member.user_id) ?? 0;

      const alerts: string[] = [];
      if (updateCount === 0) {
        alerts.push('No activity in selected period');
      }

      if (contributionRatePercent < 10) {
        alerts.push('Low contribution rate (<10%)');
      }

      if (statusChangeFrequency < 0.1) {
        alerts.push('Low status update frequency');
      }

      if (delayedTasks > 0) {
        alerts.push(`Has ${delayedTasks} overdue task(s)`);
      }

      if (stuckTasks > 0) {
        alerts.push(`Has ${stuckTasks} stuck task(s) > 2 days`);
      }

      if (noUpdateDays >= 3) {
        alerts.push(`No update in ${noUpdateDays} day(s)`);
      }

      if (statusBacktrackCount > 0) {
        alerts.push(`Status backtrack detected (${statusBacktrackCount})`);
      }

      const activityTimeline = updates
        .slice()
        .sort((a, b) => b.changed_at.getTime() - a.changed_at.getTime())
        .slice(0, 20)
        .map((item) => ({
          task_id: item.task_id,
          task_title: taskMap.get(item.task_id)?.title ?? `Task #${item.task_id}`,
          field_name: item.field_name,
          old_value: item.old_value,
          new_value: item.new_value,
          changed_at: item.changed_at.toISOString(),
        }));

      return {
        user_id: member.user_id,
        intern: {
          id: member.user.id,
          full_name: member.user.full_name,
          email: member.user.email,
        },
        metrics: {
          update_count: updateCount,
          status_change_count: statusChangeCount,
          done_transition_count: doneTransitionCount,
          assigned_task_count: userTasks.length,
          done_task_count: doneTasks,
          in_progress_task_count: inProgressTasks,
          delayed_task_count: delayedTasks,
          stuck_task_count: stuckTasks,
          status_backtrack_count: statusBacktrackCount,
          no_update_days: noUpdateDays,
          on_time_completion_rate_percent: onTimeCompletionRatePercent,
          avg_completion_time_hours: avgCompletionTimeHours,
          status_change_frequency_per_day: statusChangeFrequency,
          contribution_rate_percent: contributionRatePercent,
          last_activity_at: lastActivity ? lastActivity.toISOString() : null,
        },
        activity_timeline: activityTimeline,
        alerts,
      };
    });

    leaderboard.sort((a, b) => {
      const delta = b.metrics.contribution_rate_percent - a.metrics.contribution_rate_percent;
      if (delta !== 0) {
        return delta;
      }
      return b.metrics.update_count - a.metrics.update_count;
    });

    const trendMap = new Map<
      string,
      {
        updates: number;
        statusChanges: number;
        doneTransitions: number;
        contributors: Set<number>;
      }
    >();

    for (const item of history) {
      const key = this.getBucketKey(item.changed_at, trendBy);
      const current = trendMap.get(key) ?? {
        updates: 0,
        statusChanges: 0,
        doneTransitions: 0,
        contributors: new Set<number>(),
      };

      current.updates += 1;
      current.contributors.add(item.changed_by);

      if (item.field_name === TaskHistoryField.STATUS) {
        current.statusChanges += 1;
        if (this.normalizeStatus(item.new_value) === 'DONE') {
          current.doneTransitions += 1;
        }
      }

      trendMap.set(key, current);
    }

    const trend: TrendPoint[] = Array.from(trendMap.entries())
      .sort(([left], [right]) => (left > right ? 1 : -1))
      .map(([periodStart, value]) => ({
        period_start: periodStart,
        updates: value.updates,
        status_changes: value.statusChanges,
        done_transitions: value.doneTransitions,
        unique_contributors: value.contributors.size,
      }));

    const doneTransitionCount = leaderboard.reduce(
      (sum, item) => sum + item.metrics.done_transition_count,
      0,
    );
    const assignedTaskCount = leaderboard.reduce(
      (sum, item) => sum + item.metrics.assigned_task_count,
      0,
    );
    const doneTaskCount = leaderboard.reduce(
      (sum, item) => sum + item.metrics.done_task_count,
      0,
    );
    const inProgressTaskCount = leaderboard.reduce(
      (sum, item) => sum + item.metrics.in_progress_task_count,
      0,
    );
    const delayedTaskCount = leaderboard.reduce(
      (sum, item) => sum + item.metrics.delayed_task_count,
      0,
    );
    const statusChangeCount = leaderboard.reduce(
      (sum, item) => sum + item.metrics.status_change_count,
      0,
    );

    const membersWithCompletionData = leaderboard.filter(
      (item) => item.metrics.avg_completion_time_hours > 0,
    );

    const avgCompletionTimeHours =
      membersWithCompletionData.length > 0
        ? this.round(
            membersWithCompletionData.reduce(
              (sum, item) => sum + item.metrics.avg_completion_time_hours,
              0,
            ) / membersWithCompletionData.length,
          )
        : 0;

    const doneTasksWithDeadline = assignedTasks.filter(
      (task) => task.status === TaskStatus.DONE && Boolean(task.due_date),
    );

    const doneOnTimeCount = doneTasksWithDeadline.filter((task) => {
      if (!task.due_date) {
        return true;
      }

      const due = new Date(task.due_date);
      due.setHours(23, 59, 59, 999);
      return task.updated_at.getTime() <= due.getTime();
    }).length;

    const teamOnTimeRate =
      doneTasksWithDeadline.length > 0
        ? this.round((doneOnTimeCount / doneTasksWithDeadline.length) * 100)
        : 0;

    const teamAlerts = leaderboard
      .filter((item) => item.alerts.length > 0)
      .map((item) => `${item.intern.full_name || item.intern.email}: ${item.alerts.join('; ')}`);

    return {
      team_id: team.id,
      project_id: team.project_id,
      period: {
        from: this.toIsoDate(from),
        to: this.toIsoDate(to),
        trend_by: trendBy,
      },
      summary: {
        update_count: totalUpdates,
        status_change_count: statusChangeCount,
        done_transition_count: doneTransitionCount,
        assigned_task_count: assignedTaskCount,
        done_task_count: doneTaskCount,
        in_progress_task_count: inProgressTaskCount,
        delayed_task_count: delayedTaskCount,
        on_time_completion_rate_percent: teamOnTimeRate,
        avg_completion_time_hours: avgCompletionTimeHours,
        active_interns: activeMembers.length,
      },
      mentors: mentors.map((mentor) => ({
        id: mentor.userId,
        full_name: mentor.user?.full_name ?? `User #${mentor.userId}`,
        email: mentor.user?.email ?? '',
        role: mentor.role,
      })),
      member_movements: memberMovements,
      leaderboard,
      trend,
      team_alerts: teamAlerts,
    };
  }

  async getInternReportByTeam(
    teamId: number,
    userId: number,
    options: InternTrackingOptions = {},
  ): Promise<InternReport> {
    const report = await this.getTeamInternPerformance(teamId, options);
    const found = report.leaderboard.find((item) => item.user_id === userId);

    if (!found) {
      throw new Error('Intern not found in this team');
    }

    return found;
  }
}

export const internTrackingService = new InternTrackingService();
