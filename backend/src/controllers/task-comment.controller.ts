import { Response } from "express";
import { TaskCommentService } from "../services/task-comment.service";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";

const service = new TaskCommentService();

export class TaskCommentController {

  async create(req: AuthenticatedRequest, res: Response) {
    try {

      const comment = await service.create(
        req.user.sub,
        req.body
      );

      res.json(comment);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async getByTask(req: AuthenticatedRequest, res: Response) {
    try {

      const comments = await service.getTaskComments(
        Number(req.params.taskId),
        req.user.sub
      );

      res.json(comments);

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

      res.json({ message: "Deleted" });

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async update(req: AuthenticatedRequest, res: Response) {
  try {

    const comment = await service.update(
      Number(req.params.id),
      req.body.content,
      req.user.sub
    );

    res.json(comment);

  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
}
}