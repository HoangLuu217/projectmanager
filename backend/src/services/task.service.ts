import { AppDataSource } from "../config/database";
import { Task, TaskStatus } from "../models/task.model";
import { CreateTaskDto, UpdateTaskDto } from "../dtos/task.dto";

export class TaskService {

  private repo = AppDataSource.getRepository(Task);

  // UC42 Create task
  async create(data: CreateTaskDto) {
    const task = this.repo.create({
      ...data,
      status: TaskStatus.BACKLOG,
    });

    return this.repo.save(task);
  }

  // UC44 Change status
  async changeStatus(id: number, status: TaskStatus) {

    const task = await this.repo.findOneBy({ id });
    if (!task) throw new Error("Task not found");

    task.status = status;

    return this.repo.save(task);
  }

  // UC40 backlog → sprint
  async moveToSprint(taskId: number, sprintId: number) {

    const task = await this.repo.findOneBy({ id: taskId });
    if (!task) throw new Error("Task not found");

    task.sprint_id = sprintId;
    task.status = TaskStatus.TODO;

    return this.repo.save(task);
  }
}