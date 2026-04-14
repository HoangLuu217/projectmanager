import { AppDataSource } from "../config/database";
import { TaskComment } from "../models/task-comment.model";
import { CreateCommentDto } from "../dtos/task-comment.dto";
import { Task } from "../models/task.model";
import { ProjectMember } from "../models/project-member.model";
import { TeamMember, TeamMemberStatus } from "../models/team-member.model";
import { Sprint } from "../models/sprint.model";
import { User, UserRole } from "../models/user.model";
import { notificationService } from "./notification.service";
import { NotificationType, NotificationRefTable } from "../models/notification.model";

export class TaskCommentService {

  private repo = AppDataSource.getRepository(TaskComment);
  private taskRepo = AppDataSource.getRepository(Task);
  private memberRepo = AppDataSource.getRepository(ProjectMember);
  private teamMemberRepo = AppDataSource.getRepository(TeamMember);
  private sprintRepo = AppDataSource.getRepository(Sprint);
  private userRepo = AppDataSource.getRepository(User);

  async checkProjectMember(projectId: number, userId: number) {
    // Check if user is admin - admins can access any project
    const user = await AppDataSource.getRepository(User).findOneBy({ id: userId });
    if (user?.role === UserRole.ADMIN) {
      return; // Admins bypass membership check
    }

    const member = await this.memberRepo.findOne({
      where: { projectId, userId }
    });

    if (!member)
      throw new Error("User is not a member of this project");
  }

  async checkTeamMember(teamId: number, userId: number) {
    // Check if user is admin - admins can access any team
    const user = await this.userRepo.findOneBy({ id: userId });
    if (user?.role === UserRole.ADMIN) {
      return null; // Admins bypass team membership check
    }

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

    const savedComment = await this.repo.save(comment);

    // If this is a reply, send notification to the parent comment's author (async - don't wait)
    if (data.reply_to) {
      // Fire-and-forget: send notification in background without awaiting
      this.sendReplyNotificationAsync(data.reply_to, userId, task, data.content).catch((error) => {
        console.error("Error in async reply notification:", error);
      });
    }

    return savedComment;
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
      relations: ["user", "parentComment", "parentComment.user", "replies"],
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

  private async sendReplyNotificationAsync(replyToId: number, userId: number, task: Task, replyContent: string) {
    try {
      console.log(`[TaskComment] Creating reply to comment ${replyToId} by user ${userId}`);
      
      const parentComment = await this.repo.findOne({
        where: { id: replyToId },
        relations: ["user"]
      });

      console.log(`[TaskComment] Parent comment found:`, parentComment ? `ID ${parentComment.id}, Author ID ${parentComment.user_id}` : 'NOT FOUND');

      // Send notification to parent comment author
      if (parentComment) {
        const currentUser = await this.userRepo.findOneBy({ id: userId });
        const taskTitle = task.title || `Task #${task.id}`;
        const authorName = currentUser?.full_name || currentUser?.email || `User #${userId}`;

        console.log(`[TaskComment] Sending notification to user ${parentComment.user_id} from ${authorName}`);

        // Build action URL
        const appUrl = process.env.APP_URL || 'http://localhost:5173';
        const actionUrl = task.sprint_id
          ? `${appUrl}/projects/${task.project_id}/sprint/${task.sprint_id}/tasks/${task.id}`
          : `${appUrl}/projects/${task.project_id}/tasks/${task.id}`;

        // Send notification and email to the person being replied to (in background)
        await notificationService.sendAndSaveByUserId({
          userId: parentComment.user_id,
          type: NotificationType.TASK_COMMENTED,
          title: `${authorName} replied to your comment`,
          content: `${authorName} replied to your comment on task: "${taskTitle}"\n\nReply: "${replyContent.substring(0, 100)}${replyContent.length > 100 ? '...' : ''}"\n\nPlease click the link below to view the comment.`,
          refId: String(task.id),
          refTable: NotificationRefTable.TASK,
          actionUrl
        });

        console.log(`[TaskComment] Notification sent successfully`);
      } else {
        console.log(`[TaskComment] No notification sent: parent comment not found`);
      }
    } catch (error) {
      console.error("Error in async reply notification:", error);
      // Error is already caught by the caller's catch block
    }
  }
}