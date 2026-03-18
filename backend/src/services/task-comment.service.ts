import { AppDataSource } from "../config/database";
import { TaskComment } from "../models/task-comment.model";
import { CreateCommentDto } from "../dtos/task-comment.dto";
import { Task } from "../models/task.model";
import { ProjectMember } from "../models/project-member.model";

export class TaskCommentService {

  private repo = AppDataSource.getRepository(TaskComment);
  private taskRepo = AppDataSource.getRepository(Task);
  private memberRepo = AppDataSource.getRepository(ProjectMember);

  async checkProjectMember(projectId: number, userId: number) {

    const member = await this.memberRepo.findOne({
      where: { projectId, userId }
    });

    if (!member)
      throw new Error("User is not a member of this project");
  }

  async create(userId: number, data: CreateCommentDto) {

    const task = await this.taskRepo.findOneBy({ id: data.task_id });

    if (!task)
      throw new Error("Task not found");

    await this.checkProjectMember(task.project_id, userId);

    const comment = this.repo.create({
      ...data,
      user_id: userId,
    });

    return await this.repo.save(comment);
  }

  async getTaskComments(taskId: number) {

    return await this.repo.find({
      where: { task_id: taskId },
      relations: ["user"],
      order: { created_at: "ASC" },
    });
  }

  async delete(id: number, userId: number) {

    const comment = await this.repo.findOneBy({ id });

    if (!comment)
      throw new Error("Comment not found");

    if (comment.user_id !== userId)
      throw new Error("No permission");

    await this.repo.delete(id);
  }

  async update(id: number, content: string, userId: number) {

  const comment = await this.repo.findOneBy({ id });

  if (!comment)
    throw new Error("Comment not found");

  if (comment.user_id !== userId)
    throw new Error("No permission");

  comment.content = content;

  return await this.repo.save(comment);
}
}