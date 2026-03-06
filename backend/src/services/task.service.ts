import { AppDataSource } from "../config/database";
import { Task, TaskStatus } from "../models/task.model";
import { CreateTaskDto } from "../dtos/task.dto";

export class TaskService {

  private repo = AppDataSource.getRepository(Task);

  async create(userId: number, data: CreateTaskDto) {

    const task = this.repo.create({
      ...data,
      created_by: userId,
      status: TaskStatus.NOT_STARTED,
    });

    return this.repo.save(task);
  }

  async changeStatus(id: number, status: TaskStatus) {

    const task = await this.repo.findOneBy({ id });

    if (!task)
      throw new Error("Task not found");

    task.status = status;

    return this.repo.save(task);
  }

  async moveToSprint(taskId: number, sprintId: number | null) {

    const task = await this.repo.findOneBy({ id: taskId });

    if (!task)
      throw new Error("Task not found");

    task.sprint_id = sprintId;

    if (sprintId)
      task.status = TaskStatus.IN_PROGRESS;

    return this.repo.save(task);
  }
}