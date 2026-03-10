import { AppDataSource } from "../config/database";
import { Sprint, SprintStatus } from "../models/sprint.model";
import { Task, TaskStatus } from "../models/task.model";
import { CreateSprintDto, UpdateSprintDto } from "../dtos/sprint.dto";

export class SprintService {

  private sprintRepo = AppDataSource.getRepository(Sprint);
  private taskRepo = AppDataSource.getRepository(Task);

  async createSprint(data: CreateSprintDto) {

    const sprint = this.sprintRepo.create({
      ...data,
      status: SprintStatus.PLANNING,
    });

    return await this.sprintRepo.save(sprint);
  }

  async getProjectSprints(projectId: number) {

    return await this.sprintRepo.find({
      where: { project_id: projectId },
      order: { created_at: "DESC" },
    });
  }

  async updateSprint(id: number, data: UpdateSprintDto) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    Object.assign(sprint, data);

    return await this.sprintRepo.save(sprint);
  }

  async startSprint(id: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    sprint.status = SprintStatus.ACTIVE;

    return await this.sprintRepo.save(sprint);
  }

  async completeSprint(id: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    const doneTasks = await this.taskRepo.count({
      where: {
        sprint_id: String(id),
        status: TaskStatus.DONE,
      },
    });

    sprint.status = SprintStatus.COMPLETED;

    await this.sprintRepo.save(sprint);

    return {
      message: "Sprint completed",
      doneTasks,
    };
  }
}