import { AppDataSource } from "../config/database";
import { Task, TaskStatus } from "../models/task.model";
import { CreateTaskDto, UpdateTaskDto } from "../dtos/task.dto";
import { TaskHistoryService } from "./taskHistory.service";
import { TaskHistoryField } from "../models/task-history.model";
import { ProjectMember } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";

export class TaskService {

  private repo = AppDataSource.getRepository(Task);
  private historyService = new TaskHistoryService();
  private memberRepo = AppDataSource.getRepository(ProjectMember);
  private permissionRepo = AppDataSource.getRepository(ProjectMemberPermission);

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

  async create(userId: number, data: CreateTaskDto) {
    const projectId = Number(data.project_id);
    const sprintId = data.sprint_id != null ? Number(data.sprint_id) : null;

    if (Number.isNaN(projectId))
      throw new Error("Invalid project_id");

    if (data.sprint_id != null && Number.isNaN(sprintId))
      throw new Error("Invalid sprint_id");

    const member = await this.checkProjectMember(projectId, userId);

    await this.checkPermission(member.id, ProjectPermission.CREATE_TASK);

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

    return await this.repo.save(task);
  }

  async changeStatus(id: number, status: TaskStatus, userId: number) {

    const task = await this.repo.findOneBy({ id });

    if (!task)
      throw new Error("Task not found");

    const oldStatus = task.status;
    const member = await this.checkProjectMember(task.project_id, userId);

    await this.checkPermission(member.id, ProjectPermission.UPDATE_TASK);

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

    const member = await this.checkProjectMember(task.project_id, userId);

    await this.checkPermission(member.id, ProjectPermission.UPDATE_TASK);

    // Track changes and log history
    const changes: Array<{field: TaskHistoryField, oldValue: string | null, newValue: string | null}> = [];

    if (data.title !== undefined && data.title !== task.title) {
      changes.push({
        field: TaskHistoryField.TITLE,
        oldValue: task.title,
        newValue: data.title
      });
      task.title = data.title;
    }

    if (data.description !== undefined && data.description !== task.description) {
      changes.push({
        field: TaskHistoryField.DESCRIPTION,
        oldValue: task.description || null,
        newValue: data.description
      });
      task.description = data.description;
    }

    if (data.priority !== undefined && data.priority !== task.priority) {
      changes.push({
        field: TaskHistoryField.PRIORITY,
        oldValue: task.priority || null,
        newValue: data.priority
      });
      task.priority = data.priority;
    }

    if (data.status !== undefined && data.status !== task.status) {
      changes.push({
        field: TaskHistoryField.STATUS,
        oldValue: task.status,
        newValue: data.status
      });
      task.status = data.status;
    }

    if (data.assigned_to !== undefined && data.assigned_to !== task.assigned_to) {
      changes.push({
        field: TaskHistoryField.ASSIGNEE,
        oldValue: task.assigned_to ? String(task.assigned_to) : null,
        newValue: data.assigned_to ? String(data.assigned_to) : null
      });
      task.assigned_to = data.assigned_to;
    }

    if (data.due_date !== undefined && data.due_date !== task.due_date) {
      changes.push({
        field: TaskHistoryField.DUE_DATE,
        oldValue: task.due_date || null,
        newValue: data.due_date
      });
      task.due_date = data.due_date;
    }

    // Save task if there are changes
    if (changes.length > 0) {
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

      return updatedTask;
    }

    return task;
  }

  async getById(id: number, userId: number) {

  const task = await this.repo.findOneBy({ id });

  if (!task)
    throw new Error("Task not found");

  await this.checkProjectMember(task.project_id, userId);

  return task;
}

async delete(id: number, userId: number) {

  const task = await this.repo.findOneBy({ id });

  if (!task)
    throw new Error("Task not found");

  const member = await this.checkProjectMember(task.project_id, userId);

  // Chỉ tác giả hoặc người có quyền DELETE_TASK mới được xoá task
  if (task.created_by !== userId) {
    await this.checkPermission(member.id, ProjectPermission.DELETE_TASK);
  }

  await this.repo.delete(id);
}

async getBySprint(sprintId: number, userId: number) {

  const tasks = await this.repo.find({
    where: { sprint_id: sprintId }
  });

  if (tasks.length === 0)
    return [];

  await this.checkProjectMember(tasks[0].project_id, userId);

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
}