import { Request, Response } from "express";
import { TaskCommentService } from "../services/task-comment.service";

const service = new TaskCommentService();

export class TaskCommentController {

  async create(req: Request, res: Response) {
    try {

      const comment = await service.create(
        req.body.user_id,
        req.body
      );

      res.json(comment);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async getByTask(req: Request, res: Response) {
    try {

      const comments = await service.getTaskComments(
        Number(req.params.taskId)
      );

      res.json(comments);

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }

  async delete(req: Request, res: Response) {
    try {

      await service.delete(
        Number(req.params.id),
        req.body.user_id
      );

      res.json({ message: "Deleted" });

    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  }
}