import { Request, Response } from "express";
import { SprintService } from "../services/sprint.service";

const sprintService = new SprintService();

export class SprintController {

  async create(req: Request, res: Response) {
    try {
      const sprint = await sprintService.createSprint(req.body);
      res.json(sprint);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async getByProject(req: Request, res: Response) {
    try {
      const data = await sprintService.getProjectSprints(
        Number(req.params.projectId)
      );
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async update(req: Request, res: Response) {
    try {
      const sprint = await sprintService.updateSprint(
        Number(req.params.id),
        req.body
      );
      res.json(sprint);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async start(req: Request, res: Response) {
    try {
      const sprint = await sprintService.startSprint(
        Number(req.params.id)
      );
      res.json(sprint);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async complete(req: Request, res: Response) {
    try {
      await sprintService.completeSprint(
        Number(req.params.id)
      );
      res.json({ message: "Sprint completed" });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
}