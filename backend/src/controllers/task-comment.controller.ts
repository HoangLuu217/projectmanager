import { Request, Response } from "express";
import { TaskCommentService } from "../services/task-comment.service";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";

const service = new TaskCommentService();

export class TaskCommentController {

  async create(req: Request, res: Response) {

    const user = (req as AuthenticatedRequest).user;

    const comment = await service.create(
      user.sub,
      req.body
    );

    res.json(comment);
  }

  async getByTask(req: Request, res: Response) {

    const comments = await service.getTaskComments(
      Number(req.params.taskId)
    );

    res.json(comments);
  }

  async delete(req: Request, res: Response) {

    const user = (req as AuthenticatedRequest).user;

    await service.delete(
      Number(req.params.id),
      user.sub
    );

    res.json({ message: "Deleted" });
  }
}