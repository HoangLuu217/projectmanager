import { AppDataSource } from "../config/database";
import { Task, TaskStatus } from "../models/task.model";
import { CreateTaskDto, UpdateTaskDto } from "../dtos/task.dto";
import { TaskHistoryService } from "./taskHistory.service";
import { notificationService } from "./notification.service";
import { TaskHistoryField, TaskHistory } from "../models/task-history.model";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { TeamMember, TeamMemberStatus } from "../models/team-member.model";
import { Sprint } from "../models/sprint.model";
import { Team } from "../models/team.model";
import { In, ILike } from "typeorm";
import { TaskComment } from "../models/task-comment.model";
import { GitlabIssue } from "../models/gitlab-issue.model";
import { GitlabCommit } from "../models/gitlab-commit.model";
import { GitlabMergeRequest } from "../models/gitlab-merge-request.model";
import { User, UserRole } from "../models/user.model";
import { NotificationType, NotificationRefTable } from "../models/notification.model";

export class TaskService {

  private repo = AppDataSource.getRepository(Task);
  private historyService = new TaskHistoryService();
  private memberRepo = AppDataSource.getRepository(ProjectMember);
  private permissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private userRepo = AppDataSource.getRepository(User);
  private teamMemberRepo = AppDataSource.getRepository(TeamMember);
  private sprintRepo = AppDataSource.getRepository(Sprint);
  private teamRepo = AppDataSource.getRepository(Team);

  // Helper: Check if task is due soon (within 3 days)
  private isTaskDueSoon(dueDate: string | null): boolean {
    if (!dueDate) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(dueDate);
    due.setHours(0, 0, 0, 0);
    const daysUntilDue = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return daysUntilDue >= 1 && daysUntilDue <= 3;
  }

  // Helper: Send due date notification
  private async sendDueDateNotification(task: Task) {
    if (!task.assigned_to || !task.due_date) return;
    
    try {
      const assignee = await this.userRepo.findOne({
        where: { id: task.assigned_to }
      });

      if (assignee) {
        const appUrl = process.env.APP_URL || 'http://localhost:5173';
        const actionUrl = task.sprint_id 
          ? `${appUrl}/projects/${task.project_id}/sprint/${task.sprint_id}/tasks/${task.id}`
          : `${appUrl}/projects/${task.project_id}/tasks/${task.id}`;

        const dueDate = new Date(task.due_date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
        
        await notificationService.sendAndSaveByUserId({
          userId: assignee.id,
          type: NotificationType.TASK_ASSIGNED,
          title: `Task due soon: ${task.title}`,
          content: `Your task "${task.title}" is due on ${dueDate}.\n\nPlease ensure it is completed on time.`,
          refId: String(task.id),
          refTable: NotificationRefTable.TASK,
          actionUrl
        });
      }
    } catch (error) {
      console.error('[TaskService] Failed to send due date notification:', error);
    }
  }

  // Helper: Send ready for demo notification to mentors
  private async sendReadyForDemoNotification(task: Task) {
    if (!task.gitlab_mr_url || !task.sprint_id) {
      console.log(`[TaskService] Skipping sendReadyForDemoNotification: hasMRUrl=${!!task.gitlab_mr_url}, hasSprint=${!!task.sprint_id}`);
      return;
    }
    
    try {
      // Get sprint to find team
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (!sprint || !sprint.team_id) {
        console.log(`[TaskService] Sprint not found or no team_id`);
        return;
      }

      // Get all mentors in the team
      const mentors = await this.teamMemberRepo.find({
        where: {
          team_id: sprint.team_id,
          status: TeamMemberStatus.ACTIVE
        },
        relations: ['user']
      });

      console.log(`[TaskService] Found ${mentors.length} team members in team ${sprint.team_id}`);

      // Filter for mentors by their project role
      for (const mentor of mentors) {
        try {
          const projectMember = await this.memberRepo.findOne({
            where: {
              projectId: task.project_id,
              userId: mentor.user_id,
            }
          });

          console.log(`[TaskService] Mentor ${mentor.user_id}: projectRole=${projectMember?.role}`);

          // Send to mentors and owners
          if (projectMember?.role === ProjectRole.MENTOR || projectMember?.role === ProjectRole.OWNER) {
            const mentorUser = await this.userRepo.findOne({
              where: { id: mentor.user_id }
            });

            if (mentorUser) {
              console.log(`[TaskService] Sending READY_FOR_DEMO notification to ${mentorUser.email}`);
              const appUrl = process.env.APP_URL || 'http://localhost:5173';
              const actionUrl = `${appUrl}/projects/${task.project_id}/sprint/${task.sprint_id}/tasks/${task.id}`;

              await notificationService.sendAndSaveByUserId({
                userId: mentorUser.id,
                type: NotificationType.TASK_ASSIGNED,
                title: `Task ready for demo: ${task.title}`,
                content: `Task "${task.title}" is ready for review and demo.\n\nMerge Request: ${task.gitlab_mr_url}\n\nPlease review and approve the task if it meets the requirements.`,
                refId: String(task.id),
                refTable: NotificationRefTable.TASK,
                actionUrl
              });
            }
          }
        } catch (error) {
          console.error('[TaskService] Failed to send ready for demo notification to mentor:', error);
        }
      }
    } catch (error) {
      console.error('[TaskService] Failed to send ready for demo notifications:', error);
    }
  }

  async checkProjectMember(projectId: number, userId: number) {

    // Check if user is admin - admins can access any project
    const user = await this.userRepo.findOneBy({ id: userId });
    if (user?.role === UserRole.ADMIN) {
      return null; // Admins bypass membership check
    }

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

    // If task has a sprint with a team, verify user is a member of that team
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

    // Skip permission check for admins (member is null for admins)
    if (member) {
      await this.checkPermission(member.id, ProjectPermission.CREATE_TASK);
    }

    // If sprint_id is provided and sprint belongs to a team, verify user is a member of that team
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

    // Send notification if task is assigned to someone
    console.log(`[TaskService.create] Task created: id=${savedTask.id}, assigned_to=${savedTask.assigned_to}, created_by=${userId}`);
    
    if (savedTask.assigned_to) {
      console.log(`[TaskService.create] Sending notification to user ${savedTask.assigned_to}`);
      try {
        const assignee = await this.userRepo.findOne({
          where: { id: savedTask.assigned_to }
        });

        if (assignee) {
          console.log(`[TaskService.create] Found assignee: ${assignee.email}`);
          
          // Build action URL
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
        } else {
          console.log(`[TaskService.create] Assignee not found for user_id ${savedTask.assigned_to}`);
        }
      } catch (error) {
        console.error('[TaskService.create] Failed to send assignment notification:', error);
        // Don't throw - continue even if notification fails
      }
    } else {
      console.log(`[TaskService.create] No notification sent: assigned_to=${savedTask.assigned_to}`);
    }

    // Send due date notification if task is due soon
    if (this.isTaskDueSoon(savedTask.due_date)) {
      await this.sendDueDateNotification(savedTask);
    }

    return savedTask;
  }

  async changeStatus(id: number, status: TaskStatus, userId: number) {

    const task = await this.repo.findOneBy({ id });

    if (!task)
      throw new Error("Task not found");

    const oldStatus = task.status;
    const member = await this.checkProjectMember(task.project_id, userId);

    // For admins, skip all permission checks (member is null for admins)
    if (member) {
      // Non-admin users: Only OWNER, MENTOR, or assigned person can change status
      const isOwnerOrMentor = member.role === ProjectRole.OWNER || member.role === ProjectRole.MENTOR;
      const isAssignedToTask = task.assigned_to === userId;

      if (!isOwnerOrMentor && !isAssignedToTask) {
        throw new Error("You do not have permission to change task status. Only project owner, mentor, or the assigned person can change task status.");
      }

      // Only MENTOR or OWNER can move to DONE status
      if (status === TaskStatus.DONE && !isOwnerOrMentor) {
        throw new Error("Only project owner or mentor can mark task as done.");
      }

      // Also need UPDATE_TASK permission
      await this.checkPermission(member.id, ProjectPermission.UPDATE_TASK);
    } else {
      // Admin bypass: can always change status
      return;
    }

    // If task has a sprint with a team, verify user is a member of that team
    // OWNER and MENTOR bypass this check since they manage the project
    if (task.sprint_id && member) {
      const isOwnerOrMentor = member.role === ProjectRole.OWNER || member.role === ProjectRole.MENTOR;
      
      // Only check team membership for non-owner/mentor users
      if (!isOwnerOrMentor) {
        const sprint = await this.sprintRepo.findOne({
          where: { id: task.sprint_id }
        });

        if (sprint && sprint.team_id) {
          await this.checkTeamMember(sprint.team_id, userId);
        }
      }
    }

    // Only update and log if status actually changed
    if (oldStatus !== status) {
      task.status = status;
      const updatedTask = await this.repo.save(task);

      // Log history
      await this.historyService.log(
        id,
        userId,
        TaskHistoryField.STATUS,
        oldStatus,
        status
      );

      // Send notification to mentors if task moved to READY_FOR_DEMO with MR link
      console.log(`[TaskService] Status changed: ${oldStatus} → ${status}, hasMRUrl: ${!!updatedTask.gitlab_mr_url}`);
      if (status === TaskStatus.READY_FOR_DEMO && updatedTask.gitlab_mr_url) {
        console.log(`[TaskService] Calling sendReadyForDemoNotification for task ${updatedTask.id}`);
        await this.sendReadyForDemoNotification(updatedTask);
      }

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

    // Skip permission check for admins (member is null for admins)
    if (member) {
      await this.checkPermission(member.id, ProjectPermission.DELETE_TASK);
    }

    // If moving to a sprint with a team, verify user is a member of that team
    if (sprintId) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: sprintId }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    // If task currently has a sprint with a team, verify user is a member of that team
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

    // Log sprint change
    if (oldSprintId !== sprintId) {
      await this.historyService.log(
        taskId,
        userId,
        TaskHistoryField.SPRINT,
        oldSprintId !== null ? String(oldSprintId) : null,
        sprintId !== null ? String(sprintId) : null
      );
    }

    // Log status change if it changed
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

    // Store old assigned_to to check for changes later
    const oldAssignedTo = task.assigned_to;

    const member = await this.checkProjectMember(task.project_id, userId);

    // Skip permission check for admins (member is null for admins)
    if (member) {
      await this.checkPermission(member.id, ProjectPermission.UPDATE_TASK);
    }

    // If task has a sprint with a team, verify user is a member of that team
    if (task.sprint_id) {
      const sprint = await this.sprintRepo.findOne({
        where: { id: task.sprint_id }
      });

      if (sprint && sprint.team_id) {
        await this.checkTeamMember(sprint.team_id, userId);
      }
    }

    // Track changes and log history
    const changes: Array<{field: TaskHistoryField, oldValue: string | null, newValue: string | null}> = [];
    let hasChanges = false;

    // Helper function to normalize dates for comparison
    const normalizeDateValue = (value: any): string | null => {
      if (!value) return null;
      if (value instanceof Date) {
        return value.toISOString().split('T')[0]; // YYYY-MM-DD format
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

    // Note: Status changes should only be done via changeStatus() method to enforce permission checks
    // Status cannot be updated through the update() method
    // if (data.status !== undefined && data.status !== task.status) { ... }

    if (data.assigned_to !== undefined && data.assigned_to !== task.assigned_to) {
      // Only OWNER, MENTOR, or current assignee can change assigned_to
      // Prevent DEVELOPER from reassigning tasks to others
      const isOwnerOrMentor = member?.role === ProjectRole.OWNER || member?.role === ProjectRole.MENTOR;
      const isCurrentAssignee = task.assigned_to === userId;
      
      if (member && !isOwnerOrMentor && !isCurrentAssignee) {
        throw new Error("You do not have permission to change the assigned person. Only project owner, mentor, or current assignee can reassign this task.");
      }
      
      changes.push({
        field: TaskHistoryField.ASSIGNEE,
        oldValue: task.assigned_to ? String(task.assigned_to) : null,
        newValue: data.assigned_to ? String(data.assigned_to) : null
      });
      task.assigned_to = data.assigned_to;
      hasChanges = true;
    }

    // Normalize dates for proper comparison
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

    const oldGitlabMrUrl = task.gitlab_mr_url;
    if (data.gitlab_mr_url !== undefined && data.gitlab_mr_url !== task.gitlab_mr_url) {
      task.gitlab_mr_url = data.gitlab_mr_url;
      hasChanges = true;
    }

    // Save task if there are changes
    if (hasChanges) {
      const updatedTask = await this.repo.save(task);

      // Log all changes
      for (const change of changes) {
        await this.historyService.log(
          taskId,
          userId,
          change.field,
          change.oldValue,
          change.newValue
        );
      }

      // Send notification if assigned_to was changed
      console.log(`[TaskService.update] Task assignment changed: old=${oldAssignedTo}, new=${updatedTask.assigned_to}, userId=${userId}`);
      if (oldAssignedTo !== updatedTask.assigned_to && updatedTask.assigned_to) {
        console.log(`[TaskService.update] Sending notification to user ${updatedTask.assigned_to}`);
        try {
          const newAssignee = await this.userRepo.findOne({
            where: { id: updatedTask.assigned_to }
          });

          if (newAssignee) {
            console.log(`[TaskService.update] Found new assignee: ${newAssignee.email}`);
            
            // Build action URL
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
          } else {
            console.log(`[TaskService.update] New assignee not found for user_id ${updatedTask.assigned_to}`);
          }
        } catch (error) {
          console.error('[TaskService.update] Failed to send assignment notification:', error);
          // Don't throw - continue even if notification fails
        }

        // Send due date notification if task is due soon after assignment change
        if (this.isTaskDueSoon(updatedTask.due_date)) {
          await this.sendDueDateNotification(updatedTask);
        }
      } else {
        console.log(`[TaskService.update] No notification sent: condition check failed`);
      }

      // Send ready for demo notification if:
      // 1. Task status just changed to READY_FOR_DEMO and has MR link
      // 2. OR Task was already READY_FOR_DEMO and MR link was just added/updated
      if (updatedTask.status === TaskStatus.READY_FOR_DEMO && updatedTask.gitlab_mr_url) {
        const mrWasJustUpdated = oldGitlabMrUrl !== updatedTask.gitlab_mr_url;
        const statusJustChangedToReadyForDemo = changes.some(c => c.field === TaskHistoryField.STATUS && c.newValue === TaskStatus.READY_FOR_DEMO);
        
        if (mrWasJustUpdated || statusJustChangedToReadyForDemo) {
          await this.sendReadyForDemoNotification(updatedTask);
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

  // If task has a sprint with a team, verify user is a member of that team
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

  // If task has a sprint with a team, verify user is a member of that team
  if (task.sprint_id) {
    const sprint = await this.sprintRepo.findOne({
      where: { id: task.sprint_id }
    });

    if (sprint && sprint.team_id) {
      await this.checkTeamMember(sprint.team_id, userId);
    }
  }

  // Chỉ tác giả hoặc người có quyền DELETE_TASK mới được xoá task
  if (task.created_by !== userId) {
    // Skip permission check for admins (member is null for admins)
    if (member) {
      await this.checkPermission(member.id, ProjectPermission.DELETE_TASK);
    }
  }

  // Delete related records first to avoid foreign key constraint violations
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

  await this.checkProjectMember(sprint.project_id, userId);

  // If sprint belongs to a team, verify user is a member of that team
  if (sprint.team_id) {
    await this.checkTeamMember(sprint.team_id, userId);
  }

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

  await this.checkProjectMember(projectId, userId);

  return tasks;
}

async searchTasks(userId: number, query: string, limit: number = 10) {
  const sanitizedQuery = String(query || '').trim();
  if (sanitizedQuery.length < 2) {
    return [];
  }

  // Get projects user is member of
  const userMemberships = await this.memberRepo.find({
    where: { userId },
  });

  const userProjectIds = userMemberships.map((m) => m.projectId);

  if (userProjectIds.length === 0) {
    return [];
  }

  // Search tasks in those projects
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