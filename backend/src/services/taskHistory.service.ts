import { TaskHistory } from "../models/taskHistory.model";

export class TaskHistoryService {
  static async log(
    taskId: number,
    userId: number,
    field: string,
    oldValue: string | null,
    newValue: string | null
  ) {
    const history = TaskHistory.create({
      task_id: taskId,
      changed_by: userId,
      field_name: field,
      old_value: oldValue,
      new_value: newValue,
    });

    return history.save();
  }
}