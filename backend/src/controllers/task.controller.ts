import { Request, Response } from "express";
import { TaskService } from "../services/task.service";
import { TaskHistoryService } from "../services/taskHistory.service";

const service = new TaskService();
const historyService = new TaskHistoryService();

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

  async getHistory(req: Request, res: Response) {
    try {
      const taskId = Number(req.params.id);
      
      if (isNaN(taskId)) {
        res.status(400).json({ message: "Invalid task ID" });
        return;
      }

      const history = await historyService.getTaskHistory(taskId);
      
      res.json(history);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
}