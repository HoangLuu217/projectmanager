import { Response } from "express";
import { TaskService } from "../services/task.service";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";

const service = new TaskService();

export class TaskController {

  async create(req: AuthenticatedRequest, res: Response) {
    try {

      const task = await service.create(
        req.user.sub,
        req.body
      );

      res.json(task);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async changeStatus(req: AuthenticatedRequest, res: Response) {
    try {

      const task = await service.changeStatus(
        Number(req.params.id),
        req.body.status,
        req.user.sub
      );

      res.json(task);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async moveSprint(req: AuthenticatedRequest, res: Response) {
    try {

      const task = await service.moveToSprint(
        Number(req.params.id),
        req.body.sprint_id ?? null,
        req.user.sub
      );

      res.json(task);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
}