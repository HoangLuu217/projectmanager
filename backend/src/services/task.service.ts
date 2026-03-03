import { AppDataSource } from "../config/database";
import {
  Task,
  TaskStatus,
} from "../models/task.model";
import {
  CreateTaskDto,
} from "../dtos/task.dto";

export class TaskService {

  private repo = AppDataSource.getRepository(Task);

  /* =========================
     UC42 - CREATE TASK
  ========================= */
  async create(
    userId: number,
    data: CreateTaskDto
  ) {

    const task = this.repo.create({
      ...data,
      created_by: userId,
      status: TaskStatus.NOT_STARTED,
      sprint_id: data.sprint_id ?? null,
    });

    return this.repo.save(task);
  }

  /* =========================
     UC44 - CHANGE STATUS
  ========================= */
  async changeStatus(
    id: number,
    status: TaskStatus
  ) {

    const task = await this.repo.findOneBy({ id });
    if (!task) throw new Error("Task not found");

    task.status = status;

    return this.repo.save(task);
  }

  /* =========================
     UC40 - MOVE TASK
  ========================= */
  async moveToSprint(
    taskId: number,
    sprintId: number | null
  ) {

    const task = await this.repo.findOneBy({ id: taskId });
    if (!task) throw new Error("Task not found");

    task.sprint_id = sprintId;

    if (sprintId === null) {
      task.status = TaskStatus.NOT_STARTED;
    }

    return this.repo.save(task);
  }
}