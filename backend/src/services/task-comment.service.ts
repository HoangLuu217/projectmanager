import { AppDataSource } from "../config/database";
import { TaskComment } from "../models/task-comment.model";
import { CreateCommentDto } from "../dtos/task-comment.dto";
import { Task } from "../models/task.model";
import { ProjectMember } from "../models/project-member.model";
import { TeamMember, TeamMemberStatus } from "../models/team-member.model";
import { Sprint } from "../models/sprint.model";

export class TaskCommentService {

  private repo = AppDataSource.getRepository(TaskComment);
  private taskRepo = AppDataSource.getRepository(Task);
  private memberRepo = AppDataSource.getRepository(ProjectMember);
  private teamMemberRepo = AppDataSource.getRepository(TeamMember);
  private sprintRepo = AppDataSource.getRepository(Sprint);

  async checkProjectMember(projectId: number, userId: number) {

    const member = await this.memberRepo.findOne({
      where: { projectId, userId }
    });

    if (!member)
      throw new Error("User is not a member of this project");
  }

  async checkTeamMember(teamId: number, userId: number) {
    const teamMember = await this.teamMemberRepo.findOne({
      where: { 
        team_id: teamId, 
        user_id: userId,
        status: TeamMemberStatus.ACTIVE
      }
    });

    if (!teamMember)
      throw new Error("User is not an active member of this team");

    return teamMember;
  }

  async create(userId: number, data: CreateCommentDto) {

    const task = await this.taskRepo.findOneBy({ id: data.task_id });

    if (!task)
      throw new Error("Task not found");

    await this.checkProjectMember(task.project_id, userId);

    // If task has a sprint with a team, verify user is a member of that team
    if (task.sprint_id) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    const comment = this.repo.create({
      ...data,
      user_id: userId,
    });

    return await this.repo.save(comment);
  }

  async getTaskComments(taskId: number, userId?: number) {

    const task = await this.taskRepo.findOneBy({ id: taskId });

    if (!task)
      throw new Error("Task not found");

    // If userId is provided and task belongs to a sprint with a team, verify team membership
    if (userId && task.sprint_id) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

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

    // Get the task to verify team access
    const task = await this.taskRepo.findOneBy({ id: comment.task_id });

    if (task && task.sprint_id) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    await this.repo.delete(id);
  }

  async update(id: number, content: string, userId: number) {

  const comment = await this.repo.findOneBy({ id });

  if (!comment)
    throw new Error("Comment not found");

  if (comment.user_id !== userId)
    throw new Error("No permission");

  // Get the task to verify team access
  const task = await this.taskRepo.findOneBy({ id: comment.task_id });

  if (task && task.sprint_id) {
    const sprint = await this.sprintRepo.findOne({
      where: { id: task.sprint_id }
    });

    if (sprint && sprint.team_id) {
      await this.checkTeamMember(sprint.team_id, userId);
    }
  }

  comment.content = content;

  return await this.repo.save(comment);
}
}