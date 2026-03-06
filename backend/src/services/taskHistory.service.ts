import { AppDataSource } from "../config/database";
import { TaskHistory } from "../models/task-history.model";

export class TaskHistoryService {
  static async log(
    taskId: number,
    userId: number,
    field: string,
    oldValue: string | null,
    newValue: string | null
  ) {
    const repo = AppDataSource.getRepository(TaskHistory);
    const history = repo.create({
      task_id: taskId,
      changed_by: userId,
      field_name: field as any,
      old_value: oldValue,
      new_value: newValue,
    });
    return repo.save(history);
  }
}