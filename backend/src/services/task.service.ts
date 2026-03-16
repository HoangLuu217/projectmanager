import { AppDataSource } from "../config/database";
import { Task, TaskStatus } from "../models/task.model";
import { CreateTaskDto } from "../dtos/task.dto";

export class TaskService {

  private repo = AppDataSource.getRepository(Task);

  async create(userId: number, data: CreateTaskDto) {

    if (!userId)
      throw new Error("created_by is required");

    const task = this.repo.create({
      ...data,
      project_id: String(data.project_id),
      created_by: userId,
      status: TaskStatus.NOT_STARTED,
    } as any);

    return await this.repo.save(task);
  }

  async changeStatus(id: number, status: TaskStatus) {

    const task = await this.repo.findOneBy({ id });

    if (!task)
      throw new Error("Task not found");

    task.status = status;

    return await this.repo.save(task);
  }

  async moveToSprint(taskId: number, sprintId: number | null) {

    const task = await this.repo.findOneBy({ id: taskId });

    if (!task)
      throw new Error("Task not found");

    task.sprint_id = sprintId !== null ? String(sprintId) : null;

    if (sprintId)
      task.status = TaskStatus.IN_PROGRESS;

    return await this.repo.save(task);
  }
}