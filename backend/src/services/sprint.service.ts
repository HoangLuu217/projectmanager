import { AppDataSource } from "../config/database";
import { Sprint, SprintStatus } from "../models/sprint.model";
import { CreateSprintDto, UpdateSprintDto } from "../dtos/sprint.dto";

export class SprintService {

  private sprintRepo = AppDataSource.getRepository(Sprint);

  // UC37 - Create Sprint
  async createSprint(data: CreateSprintDto) {

    const sprint = this.sprintRepo.create({
      ...data,
      status: SprintStatus.PLANNING,
    });

    return await this.sprintRepo.save(sprint);
  }

  // Get sprint by project
  async getProjectSprints(projectId: number) {
    return this.sprintRepo.find({
      where: { project_id: projectId },
      order: { created_at: "DESC" },
    });
  }

  // UC38 - Update Sprint
  async updateSprint(id: number, data: UpdateSprintDto) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint) throw new Error("Sprint not found");

    Object.assign(sprint, data);

    return this.sprintRepo.save(sprint);
  }

  // UC39 - End Sprint
  async completeSprint(id: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint) throw new Error("Sprint not found");

    sprint.status = SprintStatus.COMPLETED;

    return this.sprintRepo.save(sprint);
  }
}