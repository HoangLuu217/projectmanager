import { AppDataSource } from "../config/database";
import { Sprint, SprintStatus } from "../models/sprint.model";
import { Task, TaskStatus } from "../models/task.model";
import { ProjectMember } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { CreateSprintDto, UpdateSprintDto } from "../dtos/sprint.dto";

export class SprintService {

  private sprintRepo = AppDataSource.getRepository(Sprint);
  private taskRepo = AppDataSource.getRepository(Task);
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

  async create(data: CreateSprintDto, userId: number) {

    const member = await this.checkProjectMember(data.project_id, userId);

    await this.checkPermission(member.id, ProjectPermission.CREATE_SPRINT);

    const sprint = this.sprintRepo.create({
      ...data,
      status: SprintStatus.PLANNING
    });

    return await this.sprintRepo.save(sprint);
  }

  async getByProject(projectId: number, userId: number) {

    await this.checkProjectMember(projectId, userId);

    return await this.sprintRepo.find({
      where: { project_id: projectId },
      order: { created_at: "DESC" }
    });
  }

  async update(id: number, data: UpdateSprintDto, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    const member = await this.checkProjectMember(sprint.project_id, userId);

    await this.checkPermission(member.id, ProjectPermission.UPDATE_SPRINT);

    Object.assign(sprint, data);

    return await this.sprintRepo.save(sprint);
  }

  async start(id: number, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    const member = await this.checkProjectMember(sprint.project_id, userId);

    await this.checkPermission(member.id, ProjectPermission.UPDATE_SPRINT);

    sprint.status = SprintStatus.ACTIVE;

    return await this.sprintRepo.save(sprint);
  }

  async complete(id: number, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    const member = await this.checkProjectMember(sprint.project_id, userId);

    await this.checkPermission(member.id, ProjectPermission.UPDATE_SPRINT);

    const doneTasks = await this.taskRepo.count({
      where: {
        sprint: { id },
        status: TaskStatus.DONE
      }
    });

    const totalTasks = await this.taskRepo.count({
      where: { sprint: { id } }
    });

    sprint.status = SprintStatus.COMPLETED;

    await this.sprintRepo.save(sprint);

    return {
      message: "Sprint completed",
      totalTasks,
      doneTasks
    };
  }
  async getById(id: number, userId: number) {

  const sprint = await this.sprintRepo.findOneBy({ id });

  if (!sprint)
    throw new Error("Sprint not found");

  await this.checkProjectMember(sprint.project_id, userId);

  return sprint;
}

async delete(id: number, userId: number) {

  const sprint = await this.sprintRepo.findOneBy({ id });

  if (!sprint)
    throw new Error("Sprint not found");

  const member = await this.checkProjectMember(sprint.project_id, userId);

  await this.checkPermission(member.id, ProjectPermission.UPDATE_SPRINT);

  await this.sprintRepo.delete(id);
}
}