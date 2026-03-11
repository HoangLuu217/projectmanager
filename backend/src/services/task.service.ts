import { AppDataSource } from "../config/database";
import { Task, TaskStatus } from "../models/task.model";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { CreateTaskDto } from "../dtos/task.dto";

export class TaskService {

  private repo = AppDataSource.getRepository(Task);
  private memberRepo = AppDataSource.getRepository(ProjectMember);

  async checkProjectMember(projectId: number, userId: number) {

    const member = await this.memberRepo.findOne({
      where: {
        projectId: projectId,
        userId: userId
      }
    });

    if (!member) {
      throw new Error("User is not a member of this project");
    }

    return member;
  }

  async create(userId: number, data: CreateTaskDto) {

    const member = await this.checkProjectMember(data.project_id, userId);

    if (
      member.role !== ProjectRole.OWNER &&
      member.role !== ProjectRole.MENTOR
    ) {
      throw new Error("No permission to create task");
    }

    const task = this.repo.create({
      ...data,
      created_by: userId,
      status: TaskStatus.NOT_STARTED
    });

    return await this.repo.save(task);
  }

  async changeStatus(id: number, status: TaskStatus, userId: number) {

    const task = await this.repo.findOneBy({ id });

    if (!task) {
      throw new Error("Task not found");
    }

    const member = await this.checkProjectMember(task.project_id, userId);

    if (
      member.role === ProjectRole.VIEWER
    ) {
      throw new Error("No permission to update task");
    }

    task.status = status;

    return await this.repo.save(task);
  }

  async moveToSprint(taskId: number, sprintId: number | null, userId: number) {

    const task = await this.repo.findOneBy({ id: taskId });

    if (!task) {
      throw new Error("Task not found");
    }

    const member = await this.checkProjectMember(task.project_id, userId);

    if (
      member.role !== ProjectRole.OWNER &&
      member.role !== ProjectRole.MENTOR
    ) {
      throw new Error("No permission to move task");
    }

    task.sprint_id = sprintId;

    if (sprintId) {
      task.status = TaskStatus.IN_PROGRESS;
    }

    return await this.repo.save(task);
  }
}