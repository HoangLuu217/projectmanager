import { AppDataSource } from "../config/database";
import { TaskComment } from "../models/task-comment.model";
import { CreateCommentDto } from "../dtos/task-comment.dto";

export class TaskCommentService {

  private repo = AppDataSource.getRepository(TaskComment);

  // UC48 Create comment
  async create(userId: number, data: CreateCommentDto) {

    const comment = this.repo.create({
      ...data,
      user_id: userId,
    });

    return this.repo.save(comment);
  }

  async getTaskComments(taskId: number) {

    return this.repo.find({
      where: { task_id: taskId },
      relations: ["user"],
      order: { created_at: "ASC" },
    });
  }

  async delete(id: number, userId: number) {

    const comment = await this.repo.findOneBy({ id });

    if (!comment) throw new Error("Comment not found");

    if (comment.user_id !== userId)
      throw new Error("No permission");

    await this.repo.remove(comment);
  }
}