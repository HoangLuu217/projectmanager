import { AppDataSource } from "../config/database";
import { Sprint, SprintStatus } from "../models/sprint.model";
import { CreateSprintDto, UpdateSprintDto } from "../dtos/sprint.dto";
import { Not } from "typeorm";
import { Task, TaskStatus } from "../models/task.model";

export class SprintService {

  private sprintRepo = AppDataSource.getRepository(Sprint);
  private taskRepo = AppDataSource.getRepository(Task);

  async createSprint(data: CreateSprintDto) {

    if (new Date(data.end_date) <= new Date(data.start_date)) {
      throw new Error("End date must be after start date");
    }

    const activeSprint = await this.sprintRepo.findOne({
      where: {
        project_id: data.project_id,
        status: SprintStatus.ACTIVE,
      },
    });

    if (activeSprint) {
      throw new Error("Project already has ACTIVE sprint");
    }

    const sprint = this.sprintRepo.create({
      ...data,
      status: SprintStatus.PLANNING,
    });

    return this.sprintRepo.save(sprint);
  }

  async getProjectSprints(projectId: number) {
    return this.sprintRepo.find({
      where: { project_id: projectId },
      order: { created_at: "DESC" },
    });
  }

  async updateSprint(id: number, data: UpdateSprintDto) {

    const sprint = await this.sprintRepo.findOneBy({ id });
    if (!sprint) throw new Error("Sprint not found");

    if (
      data.start_date &&
      data.end_date &&
      new Date(data.end_date) <= new Date(data.start_date)
    ) {
      throw new Error("Invalid sprint dates");
    }

    Object.assign(sprint, data);

    return this.sprintRepo.save(sprint);
  }

  async startSprint(id: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });
    if (!sprint) throw new Error("Sprint not found");

    const activeSprint = await this.sprintRepo.findOne({
      where: {
        project_id: sprint.project_id,
        status: SprintStatus.ACTIVE,
      },
    });

    if (activeSprint)
      throw new Error("Another sprint already ACTIVE");

    sprint.status = SprintStatus.ACTIVE;

    return this.sprintRepo.save(sprint);
  }

  async completeSprint(id: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });
    if (!sprint) throw new Error("Sprint not found");

    await this.taskRepo.update(
  {
    sprint_id: sprint.id,
    status: Not(TaskStatus.DONE),
  },
  {
    sprint_id: null,
  }
);

    sprint.status = SprintStatus.COMPLETED;

    return this.sprintRepo.save(sprint);
  }
}