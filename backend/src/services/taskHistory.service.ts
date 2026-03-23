import { AppDataSource } from "../config/database";
import { TaskHistory } from "../models/task-history.model";
import { Task } from '../models/task.model';
import { TeamMember, TeamMemberStatus } from '../models/team-member.model';
import {
  emitInternTrackingChanged,
  emitTaskHistoryChanged,
} from '../socket/team-realtime.socket';

export class TaskHistoryService {
  private repo = AppDataSource.getRepository(TaskHistory);
  private taskRepository = AppDataSource.getRepository(Task);
  private teamMemberRepository = AppDataSource.getRepository(TeamMember);

  private async getImpactedTeamIds(taskId: number, changedBy: number): Promise<number[]> {
    const task = await this.taskRepository.findOne({ where: { id: taskId } });
    if (!task) {
      return [];
    }

    const memberships = await this.teamMemberRepository.find({
      where: {
        user_id: changedBy,
        status: TeamMemberStatus.ACTIVE,
      },
      relations: ['team'],
    });

    const teamIds = memberships
      .filter((member) => member.team?.project_id === task.project_id)
      .map((member) => member.team_id);

    return Array.from(new Set(teamIds));
  }

  async log(
    taskId: number,
    userId: number,
    field: string,
    oldValue: string | null,
    newValue: string | null
  ) {
    const history = this.repo.create({
      task_id: taskId,
      changed_by: userId,
      field_name: field as any,
      old_value: oldValue,
      new_value: newValue,
    });
    const saved = await this.repo.save(history);

    const teamIds = await this.getImpactedTeamIds(taskId, userId);
    const occurredAt = new Date().toISOString();

    for (const teamId of teamIds) {
      emitTaskHistoryChanged({
        type: 'changed',
        team_id: teamId,
        source: 'task-history',
        occurred_at: occurredAt,
        data: {
          task_id: taskId,
          changed_by: userId,
          field_name: field,
          old_value: oldValue,
          new_value: newValue,
          history_id: saved.id,
        },
      });

      emitInternTrackingChanged({
        type: 'changed',
        team_id: teamId,
        source: 'intern-tracking',
        occurred_at: occurredAt,
        data: {
          reason: 'task-history-updated',
          task_id: taskId,
          changed_by: userId,
          field_name: field,
        },
      });
    }

    return saved;
  }

  async getTaskHistory(taskId: number): Promise<TaskHistory[]> {
    return await this.repo.find({
      where: { task_id: taskId },
      relations: ['changedByUser'],
      order: { changed_at: 'DESC' },
    });
  }
}