import { AppDataSource } from "../config/database";
import { Task, TaskStatus } from "../models/task.model";
import { ProjectMember } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { CreateTaskDto } from "../dtos/task.dto";

export class TaskService {

  private repo = AppDataSource.getRepository(Task);
  private memberRepo = AppDataSource.getRepository(ProjectMember);
  private permissionRepo = AppDataSource.getRepository(ProjectMemberPermission);

  async checkProjectMember(projectId: number, userId: number) {

    const member = await this.memberRepo.findOne({
      where: { projectId, userId }
    });

    if (!member)
      throw new Error("User is not a member of this project");

    return member;
  }

  async checkPermission(memberId: number, permission: ProjectPermission) {

    const perm = await this.permissionRepo.findOne({
      where: {
        project_member_id: memberId,
        permission
      }
    });

    if (!perm)
      throw new Error("No permission");
  }

  async create(userId: number, data: CreateTaskDto) {

    const member = await this.checkProjectMember(data.project_id, userId);

    await this.checkPermission(member.id, ProjectPermission.CREATE_TASK);

    const task = this.repo.create({
      ...data,
      created_by: userId,
      status: TaskStatus.NOT_STARTED
    });

    return await this.repo.save(task);
  }

  async changeStatus(id: number, status: TaskStatus, userId: number) {

    const task = await this.repo.findOneBy({ id });

    if (!task)
      throw new Error("Task not found");

    const member = await this.checkProjectMember(task.project_id, userId);

    await this.checkPermission(member.id, ProjectPermission.UPDATE_TASK);

    task.status = status;

    return await this.repo.save(task);
  }

  async moveToSprint(taskId: number, sprintId: number | null, userId: number) {

    const task = await this.repo.findOneBy({ id: taskId });

    if (!task)
      throw new Error("Task not found");

    const member = await this.checkProjectMember(task.project_id, userId);

    await this.checkPermission(member.id, ProjectPermission.UPDATE_TASK);

    task.sprint_id = sprintId;

    if (sprintId)
      task.status = TaskStatus.IN_PROGRESS;

    return await this.repo.save(task);
  }

  async getById(id: number, userId: number) {

  const task = await this.repo.findOneBy({ id });

  if (!task)
    throw new Error("Task not found");

  await this.checkProjectMember(task.project_id, userId);

  return task;
}

async delete(id: number, userId: number) {

  const task = await this.repo.findOneBy({ id });

  if (!task)
    throw new Error("Task not found");

  const member = await this.checkProjectMember(task.project_id, userId);

  await this.checkPermission(member.id, ProjectPermission.UPDATE_TASK);

  await this.repo.delete(id);
}

async getBySprint(sprintId: number, userId: number) {

  const tasks = await this.repo.find({
    where: { sprint_id: sprintId }
  });

  if (tasks.length === 0)
    return [];

  await this.checkProjectMember(tasks[0].project_id, userId);

  return tasks;
}
}