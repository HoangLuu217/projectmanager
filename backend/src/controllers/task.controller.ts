import { Request, Response } from "express";
import { TaskService } from "../services/task.service";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { TaskHistoryService } from "../services/taskHistory.service";

const service = new TaskService();
const historyService = new TaskHistoryService();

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

async getById(req: AuthenticatedRequest, res: Response) {
try {


  const task = await service.getById(
    Number(req.params.id),
    req.user.sub
  );

  res.json(task);

} catch (err: any) {
  res.status(400).json({ message: err.message });
}


}

async update(req: AuthenticatedRequest, res: Response) {
try {


  const task = await service.update(
    Number(req.params.id),
    req.body,
    req.user.sub
  );

  res.json(task);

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

  res.json({ message: "Task deleted" });

} catch (err: any) {
  res.status(400).json({ message: err.message });
}


}

async getBySprint(req: AuthenticatedRequest, res: Response) {
try {


  const tasks = await service.getBySprint(
    Number(req.params.sprintId),
    req.user.sub
  );

  res.json(tasks);

} catch (err: any) {
  res.status(400).json({ message: err.message });
}


}

async getByProject(req: AuthenticatedRequest, res: Response) {
try {


  const tasks = await service.getByProject(
    Number(req.params.projectId),
    req.user.sub
  );

  res.json(tasks);

} catch (err: any) {
  res.status(400).json({ message: err.message });
}


}

async searchTasks(req: AuthenticatedRequest, res: Response) {
try {
  const query = String(req.query.query || '').trim();

  if (query.length < 2) {
    return res.json([]);
  }

  const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 10, 1), 20);
  const tasks = await service.searchTasks(req.user.sub, query, limit);
  res.json(tasks);
} catch (err: any) {
  res.status(500).json({ message: err.message });
}
}
}
