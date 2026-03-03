import { Request, Response } from "express";
import { SprintService } from "../services/sprint.service";

const sprintService = new SprintService();

export class SprintController {

  async create(req: Request, res: Response) {
    const sprint = await sprintService.createSprint(req.body);
    res.json(sprint);
  }

  async getByProject(req: Request, res: Response) {
    const data = await sprintService.getProjectSprints(
      Number(req.params.projectId)
    );
    res.json(data);
  }

  async update(req: Request, res: Response) {
    const sprint = await sprintService.updateSprint(
      Number(req.params.id),
      req.body
    );
    res.json(sprint);
  }

  async complete(req: Request, res: Response) {
    const sprint = await sprintService.completeSprint(
      Number(req.params.id)
    );
    res.json({ message: "Sprint completed" });
  }
}