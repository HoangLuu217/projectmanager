import { AppDataSource } from "../config/database";
import { Task, TaskStatus } from "../models/task.model";
import { CreateTaskDto, UpdateTaskDto } from "../dtos/task.dto";
import { notificationService } from "./notification.service";
import { TaskHistoryField, TaskHistory } from "../models/task-history.model";
import { ProjectMember } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { TeamMember, TeamMemberStatus } from "../models/team-member.model";
import { Sprint } from "../models/sprint.model";
import { In, ILike } from "typeorm";
import { TaskComment } from "../models/task-comment.model";
import { GitlabIssue } from "../models/gitlab-issue.model";
import { GitlabCommit } from "../models/gitlab-commit.model";
import { GitlabMergeRequest } from "../models/gitlab-merge-request.model";
import { User, UserRole } from "../models/user.model";
import { NotificationType, NotificationRefTable } from "../models/notification.model";
import { CreateCommentDto } from "../dtos/task-comment.dto";

// ============================================
// TASK HISTORY SERVICE - Track task changes
// ============================================

export class AdminTaskHistoryService {
  private repo = AppDataSource.getRepository(TaskHistory);
  private taskRepository = AppDataSource.getRepository(Task);
  private teamMemberRepository = AppDataSource.getRepository(TeamMember);

  private async getImpactedTeamIds(taskId: number, changedBy: number): Promise<number[]> {
    const task = await this.taskRepository.findOne({ where: { id: taskId } });
    if (!task) {
      return [];
    }

    const memberships = await this.teamMemberRepository.find({
      where: {
        user_id: changedBy,
        status: TeamMemberStatus.ACTIVE,
      },
      relations: ['team'],
    });

    const teamIds = memberships
      .filter((member) => member.team?.project_id === task.project_id)
      .map((member) => member.team_id);

    return Array.from(new Set(teamIds));
  }

  async log(
    taskId: number,
    userId: number,
    field: string,
    oldValue: string | null,
    newValue: string | null
  ) {
    const history = this.repo.create({
      task_id: taskId,
      changed_by: userId,
      field_name: field as any,
      old_value: oldValue,
      new_value: newValue,
    });
    const saved = await this.repo.save(history);

    const teamIds = await this.getImpactedTeamIds(taskId, userId);
    const occurredAt = new Date().toISOString();

    for (const teamId of teamIds) {
      // TODO: Emit socket event if needed
    }

    return saved;
  }

  async getTaskHistory(taskId: number): Promise<TaskHistory[]> {
    return await this.repo.find({
      where: { task_id: taskId },
      relations: ['changedByUser'],
      order: { changed_at: 'DESC' },
    });
  }
}

// ============================================
// TASK SERVICE - CRUD and business logic
// ============================================

export class AdminTaskService {
  private repo = AppDataSource.getRepository(Task);
  private historyService = new AdminTaskHistoryService();
  private memberRepo = AppDataSource.getRepository(ProjectMember);
  private permissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private userRepo = AppDataSource.getRepository(User);
  private teamMemberRepo = AppDataSource.getRepository(TeamMember);
  private sprintRepo = AppDataSource.getRepository(Sprint);

  async checkProjectMember(projectId: number, userId: number) {
    const member = await this.memberRepo.findOne({
      where: { projectId, userId }
    });

    if (!member)
      throw new Error("User is not a member of this project");

    return member;
  }

  async checkPermission(memberId: number, permission: ProjectPermission) {
    const perm = await this.permissionRepo.findOne({
      where: {
        project_member_id: memberId,
        permission
      }
    });

    if (!perm)
      throw new Error("No permission");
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

  async checkTeamAccessForTask(taskId: number, userId: number) {
    const task = await this.repo.findOne({
      where: { id: taskId },
      relations: ['sprint']
    });

    if (!task)
      throw new Error("Task not found");

    if (task.sprint_id) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    return task;
  }

  async create(userId: number, data: CreateTaskDto) {
    const projectId = Number(data.project_id);
    const sprintId = data.sprint_id != null ? Number(data.sprint_id) : null;

    if (Number.isNaN(projectId))
      throw new Error("Invalid project_id");

    if (data.sprint_id != null && Number.isNaN(sprintId))
      throw new Error("Invalid sprint_id");

    const member = await this.checkProjectMember(projectId, userId);
    await this.checkPermission(member.id, ProjectPermission.CREATE_TASK);

    if (sprintId) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: sprintId }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    const task = this.repo.create({
      project_id: projectId,
      sprint_id: sprintId,
      title: data.title,
      description: data.description ?? null,
      priority: data.priority,
      assigned_to: data.assigned_to ?? null,
      due_date: data.due_date ?? null,
      created_by: userId,
      status: TaskStatus.NOT_STARTED
    });

    const savedTask = await this.repo.save(task);

    console.log(`[AdminTaskService.create] Task created: id=${savedTask.id}, assigned_to=${savedTask.assigned_to}`);
    
    if (savedTask.assigned_to) {
      console.log(`[AdminTaskService.create] Sending notification to user ${savedTask.assigned_to}`);
      try {
        const assignee = await this.userRepo.findOne({
          where: { id: savedTask.assigned_to }
        });

        if (assignee) {
          const appUrl = process.env.APP_URL || 'http://localhost:5173';
          const actionUrl = savedTask.sprint_id 
            ? `${appUrl}/projects/${savedTask.project_id}/sprint/${savedTask.sprint_id}/tasks/${savedTask.id}`
            : `${appUrl}/projects/${savedTask.project_id}/tasks/${savedTask.id}`;
          
          await notificationService.sendAndSaveByUserId({
            userId: assignee.id,
            type: NotificationType.TASK_ASSIGNED,
            title: `Task assigned to you: ${savedTask.title}`,
            content: `You have been assigned a new task: "${savedTask.title}"${savedTask.description ? '\n\nDescription: ' + savedTask.description : ''}\n\nPlease click the link below to view the task details.`,
            refId: String(savedTask.id),
            refTable: NotificationRefTable.TASK,
            actionUrl
          });
        }
      } catch (error) {
        console.error('[AdminTaskService.create] Failed to send assignment notification:', error);
      }
    }

    return savedTask;
  }

  async changeStatus(id: number, status: TaskStatus, userId: number) {
    const task = await this.repo.findOneBy({ id });

    if (!task)
      throw new Error("Task not found");

    const oldStatus = task.status;
    const member = await this.checkProjectMember(task.project_id, userId);
    await this.checkPermission(member.id, ProjectPermission.UPDATE_TASK);

    if (task.sprint_id) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    if (oldStatus !== status) {
      task.status = status;
      const updatedTask = await this.repo.save(task);

      await this.historyService.log(
        id,
        userId,
        TaskHistoryField.STATUS,
        oldStatus,
        status
      );

      return updatedTask;
    }

    return task;
  }

  async moveToSprint(taskId: number, sprintId: number | null, userId: number) {
    const task = await this.repo.findOneBy({ id: taskId });

    if (!task)
      throw new Error("Task not found");

    const oldSprintId = task.sprint_id;
    const oldStatus = task.status;
    const member = await this.checkProjectMember(task.project_id, userId);
    await this.checkPermission(member.id, ProjectPermission.DELETE_TASK);

    if (sprintId) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: sprintId }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    if (task.sprint_id) {
      const oldSprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (oldSprint && oldSprint.team_id) {
        await this.checkTeamMember(oldSprint.team_id, userId);
      }
    }

    task.sprint_id = sprintId;

    if (sprintId)
      task.status = TaskStatus.IN_PROGRESS;

    const updatedTask = await this.repo.save(task);

    if (oldSprintId !== sprintId) {
      await this.historyService.log(
        taskId,
        userId,
        TaskHistoryField.SPRINT,
        oldSprintId !== null ? String(oldSprintId) : null,
        sprintId !== null ? String(sprintId) : null
      );
    }

    if (oldStatus !== task.status) {
      await this.historyService.log(
        taskId,
        userId,
        TaskHistoryField.STATUS,
        oldStatus,
        task.status
      );
    }

    return updatedTask;
  }

  async update(taskId: number, data: UpdateTaskDto, userId: number) {
    const task = await this.repo.findOneBy({ id: taskId });

    if (!task)
      throw new Error("Task not found");

    const oldAssignedTo = task.assigned_to;
    const member = await this.checkProjectMember(task.project_id, userId);
    await this.checkPermission(member.id, ProjectPermission.UPDATE_TASK);

    if (task.sprint_id) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    const changes: Array<{field: TaskHistoryField, oldValue: string | null, newValue: string | null}> = [];
    let hasChanges = false;

    const normalizeDateValue = (value: any): string | null => {
      if (!value) return null;
      if (value instanceof Date) {
        return value.toISOString().split('T')[0];
      }
      return String(value);
    };

    if (data.title !== undefined && data.title !== task.title) {
      changes.push({
        field: TaskHistoryField.TITLE,
        oldValue: task.title,
        newValue: data.title
      });
      task.title = data.title;
      hasChanges = true;
    }

    if (data.description !== undefined && data.description !== task.description) {
      changes.push({
        field: TaskHistoryField.DESCRIPTION,
        oldValue: task.description || null,
        newValue: data.description
      });
      task.description = data.description;
      hasChanges = true;
    }

    if (data.priority !== undefined && data.priority !== task.priority) {
      changes.push({
        field: TaskHistoryField.PRIORITY,
        oldValue: task.priority || null,
        newValue: data.priority
      });
      task.priority = data.priority;
      hasChanges = true;
    }

    if (data.status !== undefined && data.status !== task.status) {
      changes.push({
        field: TaskHistoryField.STATUS,
        oldValue: task.status,
        newValue: data.status
      });
      task.status = data.status;
      hasChanges = true;
    }

    if (data.assigned_to !== undefined && data.assigned_to !== task.assigned_to) {
      changes.push({
        field: TaskHistoryField.ASSIGNEE,
        oldValue: task.assigned_to ? String(task.assigned_to) : null,
        newValue: data.assigned_to ? String(data.assigned_to) : null
      });
      task.assigned_to = data.assigned_to;
      hasChanges = true;
    }

    const oldDueDateNormalized = normalizeDateValue(task.due_date);
    const newDueDateNormalized = normalizeDateValue(data.due_date);
    
    if (data.due_date !== undefined && newDueDateNormalized !== oldDueDateNormalized) {
      changes.push({
        field: TaskHistoryField.DUE_DATE,
        oldValue: oldDueDateNormalized,
        newValue: newDueDateNormalized
      });
      task.due_date = data.due_date;
      hasChanges = true;
    }

    if (data.gitlab_mr_url !== undefined && data.gitlab_mr_url !== task.gitlab_mr_url) {
      task.gitlab_mr_url = data.gitlab_mr_url;
      hasChanges = true;
    }

    if (hasChanges) {
      const updatedTask = await this.repo.save(task);

      for (const change of changes) {
        await this.historyService.log(
          taskId,
          userId,
          change.field,
          change.oldValue,
          change.newValue
        );
      }

      console.log(`[AdminTaskService.update] Task assignment changed: old=${oldAssignedTo}, new=${updatedTask.assigned_to}`);
      if (oldAssignedTo !== updatedTask.assigned_to && updatedTask.assigned_to) {
        try {
          const newAssignee = await this.userRepo.findOne({
            where: { id: updatedTask.assigned_to }
          });

          if (newAssignee) {
            const appUrl = process.env.APP_URL || 'http://localhost:5173';
            const actionUrl = updatedTask.sprint_id 
              ? `${appUrl}/projects/${updatedTask.project_id}/sprint/${updatedTask.sprint_id}/tasks/${updatedTask.id}`
              : `${appUrl}/projects/${updatedTask.project_id}/tasks/${updatedTask.id}`;
            
            await notificationService.sendAndSaveByUserId({
              userId: newAssignee.id,
              type: NotificationType.TASK_ASSIGNED,
              title: `Task assigned to you: ${updatedTask.title}`,
              content: `You have been assigned a task: "${updatedTask.title}"${updatedTask.description ? '\n\nDescription: ' + updatedTask.description : ''}\n\nPlease click the link below to view the task details.`,
              refId: String(updatedTask.id),
              refTable: NotificationRefTable.TASK,
              actionUrl
            });
          }
        } catch (error) {
          console.error('[AdminTaskService.update] Failed to send assignment notification:', error);
        }
      }

      return updatedTask;
    }

    return task;
  }

  async getById(id: number, userId: number) {
    const task = await this.repo.findOneBy({ id });

    if (!task)
      throw new Error("Task not found");

    await this.checkProjectMember(task.project_id, userId);

    if (task.sprint_id) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    return task;
  }

  async delete(id: number, userId: number) {
    const task = await this.repo.findOneBy({ id });

    if (!task)
      throw new Error("Task not found");

    const member = await this.checkProjectMember(task.project_id, userId);

    if (task.sprint_id) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    if (task.created_by !== userId) {
      await this.checkPermission(member.id, ProjectPermission.DELETE_TASK);
    }

    const historyRepo = AppDataSource.getRepository(TaskHistory);
    const commentRepo = AppDataSource.getRepository(TaskComment);
    const issueRepo = AppDataSource.getRepository(GitlabIssue);
    const commitRepo = AppDataSource.getRepository(GitlabCommit);
    const mergeRequestRepo = AppDataSource.getRepository(GitlabMergeRequest);

    await historyRepo.delete({ task_id: id });
    await commentRepo.delete({ task_id: id });
    await issueRepo.delete({ task_id: id });
    await commitRepo.delete({ task_id: id });
    await mergeRequestRepo.delete({ task_id: id });

    await this.repo.delete(id);
  }

  async getBySprint(sprintId: number, userId: number) {
    const sprint = await this.sprintRepo.findOne({
      where: { id: sprintId }
    });

    if (!sprint)
      throw new Error("Sprint not found");

    // For admin views, we don't require project membership
    // The permission middleware already checked if user is admin

    const tasks = await this.repo.find({
      where: { sprint_id: sprintId }
    });

    return tasks;
  }

  async getByProject(projectId: number, userId: number) {
    const tasks = await this.repo.find({
      where: { project_id: projectId }
    });

    if (tasks.length === 0)
      return [];

    // For admin views, we don't require project membership
    // The permission middleware already checked if user is admin

    return tasks;
  }

  async searchTasks(userId: number, query: string, limit: number = 10) {
    const sanitizedQuery = String(query || '').trim();
    if (sanitizedQuery.length < 2) {
      return [];
    }

    const userMemberships = await this.memberRepo.find({
      where: { userId },
    });

    const userProjectIds = userMemberships.map((m) => m.projectId);

    if (userProjectIds.length === 0) {
      return [];
    }

    const tasks = await this.repo.find({
      where: [
        {
          project_id: In(userProjectIds),
          title: ILike(`%${sanitizedQuery}%`),
        },
        {
          project_id: In(userProjectIds),
          description: ILike(`%${sanitizedQuery}%`),
        },
      ],
      take: limit,
    });

    return tasks.map((task) => ({
      id: task.id,
      name: task.title,
      description: task.description,
      project_id: task.project_id,
      type: 'task' as const,
    }));
  }
}

// ============================================
// TASK COMMENT SERVICE - Comment management
// ============================================

export class AdminTaskCommentService {
  private repo = AppDataSource.getRepository(TaskComment);
  private taskRepo = AppDataSource.getRepository(Task);
  private memberRepo = AppDataSource.getRepository(ProjectMember);
  private teamMemberRepo = AppDataSource.getRepository(TeamMember);
  private sprintRepo = AppDataSource.getRepository(Sprint);
  private userRepo = AppDataSource.getRepository(User);

  async checkProjectMember(projectId: number, userId: number) {
    // Check if user is admin - admins can access any project
    const user = await this.userRepo.findOneBy({ id: userId });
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

    if (data.reply_to) {
      console.log(`[AdminTaskComment] Creating reply to comment ${data.reply_to} by user ${userId}`);
      try {
        const parentComment = await this.repo.findOne({
          where: { id: data.reply_to },
          relations: ["user"]
        });

        if (parentComment) {
          const currentUser = await this.userRepo.findOneBy({ id: userId });
          const taskTitle = task.title || `Task #${task.id}`;
          const authorName = currentUser?.full_name || currentUser?.email || `User #${userId}`;

          console.log(`[AdminTaskComment] Sending notification to user ${parentComment.user_id}`);

          const appUrl = process.env.APP_URL || 'http://localhost:5173';
          const actionUrl = task.sprint_id
            ? `${appUrl}/projects/${task.project_id}/sprint/${task.sprint_id}/tasks/${task.id}`
            : `${appUrl}/projects/${task.project_id}/tasks/${task.id}`;

          await notificationService.sendAndSaveByUserId({
            userId: parentComment.user_id,
            type: NotificationType.TASK_COMMENTED,
            title: `${authorName} replied to your comment`,
            content: `${authorName} replied to your comment on task: "${taskTitle}"\n\nReply: "${data.content.substring(0, 100)}${data.content.length > 100 ? '...' : ''}"\n\nPlease click the link below to view the comment.`,
            refId: String(task.id),
            refTable: NotificationRefTable.TASK,
            actionUrl
          });
        }
      } catch (error) {
        console.error("Error sending reply notification:", error);
      }
    }

    return savedComment;
  }

  async getTaskComments(taskId: number, userId?: number) {
    const task = await this.taskRepo.findOneBy({ id: taskId });

    if (!task)
      throw new Error("Task not found");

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
