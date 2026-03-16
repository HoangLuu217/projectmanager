import { Request, Response } from "express";
import { TaskService } from "../services/task.service";

const service = new TaskService();

export class TaskController {

  async create(req: Request, res: Response) {
    try {

      const task = await service.create(
        req.body.created_by,
        req.body
      );

      res.json(task);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async changeStatus(req: Request, res: Response) {
    try {

      const task = await service.changeStatus(
        Number(req.params.id),
        req.body.status
      );

      res.json(task);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async moveSprint(req: Request, res: Response) {
    try {

      const task = await service.moveToSprint(
        Number(req.params.id),
        req.body.sprint_id ?? null
      );

      res.json(task);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
}