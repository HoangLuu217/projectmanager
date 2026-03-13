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
      // Get userId from auth middleware or body
      const userId = (req as any).user?.id || req.body.changed_by;
      
      if (!userId) {
        res.status(400).json({ message: "User ID is required" });
        return;
      }

      const task = await service.changeStatus(
        Number(req.params.id),
        req.body.status,
        userId
      );

      res.json(task);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async moveSprint(req: Request, res: Response) {
    try {
      // Get userId from auth middleware or body
      const userId = (req as any).user?.id || req.body.changed_by;
      
      if (!userId) {
        res.status(400).json({ message: "User ID is required" });
        return;
      }

      const task = await service.moveToSprint(
        Number(req.params.id),
        req.body.sprint_id ?? null,
        userId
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

  async update(req: Request, res: Response) {
    try {
      const taskId = Number(req.params.id);
      
      if (isNaN(taskId)) {
        res.status(400).json({ message: "Invalid task ID" });
        return;
      }

      // Get userId from auth middleware or body
      const userId = (req as any).user?.id || req.body.changed_by;
      
      if (!userId) {
        res.status(400).json({ message: "User ID is required" });
        return;
      }

      const task = await service.update(taskId, req.body, userId);
      
      res.json(task);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
}