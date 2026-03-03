import { Request, Response } from "express";
import { TaskService } from "../services/task.service";

const service = new TaskService();

export class TaskController {

  async create(req: Request, res: Response) {
    res.json(await service.create(req.body));
  }

  async changeStatus(req: Request, res: Response) {
    res.json(
      await service.changeStatus(
        Number(req.params.id),
        req.body.status
      )
    );
  }

  async moveSprint(req: Request, res: Response) {
    res.json(
      await service.moveToSprint(
        Number(req.params.id),
        req.body.sprint_id
      )
    );
  }
}