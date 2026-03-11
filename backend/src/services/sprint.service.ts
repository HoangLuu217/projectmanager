import { AppDataSource } from "../config/database";
import { Sprint, SprintStatus } from "../models/sprint.model";
import { Task, TaskStatus } from "../models/task.model";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { CreateSprintDto, UpdateSprintDto } from "../dtos/sprint.dto";

export class SprintService {

  private sprintRepo = AppDataSource.getRepository(Sprint);
  private taskRepo = AppDataSource.getRepository(Task);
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

  async create(data: CreateSprintDto, userId: number) {

    const member = await this.checkProjectMember(data.project_id, userId);

    if (
      member.role !== ProjectRole.OWNER &&
      member.role !== ProjectRole.MENTOR
    ) {
      throw new Error("No permission to create sprint");
    }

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

    if (!sprint) {
      throw new Error("Sprint not found");
    }

    const member = await this.checkProjectMember(sprint.project_id, userId);

    if (
      member.role !== ProjectRole.OWNER &&
      member.role !== ProjectRole.MENTOR
    ) {
      throw new Error("No permission to update sprint");
    }

    Object.assign(sprint, data);

    return await this.sprintRepo.save(sprint);
  }

  async start(id: number, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint) {
      throw new Error("Sprint not found");
    }

    const member = await this.checkProjectMember(sprint.project_id, userId);

    if (
      member.role !== ProjectRole.OWNER &&
      member.role !== ProjectRole.MENTOR
    ) {
      throw new Error("No permission to start sprint");
    }

    sprint.status = SprintStatus.ACTIVE;

    return await this.sprintRepo.save(sprint);
  }

  async complete(id: number, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint) {
      throw new Error("Sprint not found");
    }

    const member = await this.checkProjectMember(sprint.project_id, userId);

    if (
      member.role !== ProjectRole.OWNER &&
      member.role !== ProjectRole.MENTOR
    ) {
      throw new Error("No permission to complete sprint");
    }

    const doneTasks = await this.taskRepo.count({
      where: {
        sprint: { id },
        status: TaskStatus.DONE
      }
    });

    const totalTasks = await this.taskRepo.count({
      where: {
        sprint: { id }
      }
    });

    sprint.status = SprintStatus.COMPLETED;

    await this.sprintRepo.save(sprint);

    return {
      message: "Sprint completed",
      totalTasks,
      doneTasks
    };
  }
}