import { Response } from "express";
import { SprintService } from "../services/sprint.service";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";

const service = new SprintService();

export class SprintController {

  async create(req: AuthenticatedRequest, res: Response) {
    try {

      const sprint = await service.create(
        req.body,
        req.user.sub
      );

      res.json(sprint);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async getByProject(req: AuthenticatedRequest, res: Response) {
    try {

      const sprints = await service.getByProject(
        Number(req.params.projectId),
        req.user.sub
      );

      res.json(sprints);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async getByTeam(req: AuthenticatedRequest, res: Response) {
    try {

      const sprints = await service.getByTeam(
        Number(req.params.teamId),
        req.user.sub
      );

      res.json(sprints);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async getById(req: AuthenticatedRequest, res: Response) {
    try {

      const sprint = await service.getById(
        Number(req.params.id),
        req.user.sub
      );

      res.json(sprint);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async update(req: AuthenticatedRequest, res: Response) {
    try {

      const sprint = await service.update(
        Number(req.params.id),
        req.body,
        req.user.sub
      );

      res.json(sprint);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async delete(req: AuthenticatedRequest, res: Response) {
    try {

      await service.delete(
        Number(req.params.id),
        req.user.sub
      );

      res.json({ message: "Sprint deleted" });

    } catch (err: any) {
      console.error('Delete sprint error:', err);
      const message = err?.message || err?.toString?.() || 'Unknown error';
      res.status(400).json({ 
        message: `Delete failed: ${message}`,
        error: err?.toString?.()
      });
    }
  }

  async start(req: AuthenticatedRequest, res: Response) {
    try {

      const sprint = await service.start(
        Number(req.params.id),
        req.user.sub
      );

      res.json(sprint);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async complete(req: AuthenticatedRequest, res: Response) {
    try {

      const result = await service.complete(
        Number(req.params.id),
        req.user.sub
      );

      res.json(result);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
}