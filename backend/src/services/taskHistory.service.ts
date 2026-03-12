import { AppDataSource } from "../config/database";
import { TaskHistory } from "../models/task-history.model";

export class TaskHistoryService {
  private repo = AppDataSource.getRepository(TaskHistory);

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
    return this.repo.save(history);
  }

  async getTaskHistory(taskId: number): Promise<TaskHistory[]> {
    return await this.repo.find({
      where: { task_id: taskId },
      relations: ['changedByUser'],
      order: { changed_at: 'DESC' },
    });
  }
}