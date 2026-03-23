import { Request, Response, NextFunction } from "express";
import { AppDataSource } from "../config/database";
import { AuthenticatedRequest } from "./auth.middleware";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { Sprint } from "../models/sprint.model";
import { Task } from "../models/task.model";

async function resolveProjectId(req: Request): Promise<number | null> {
  const bodyProjectId = req.body?.project_id || req.body?.projectId || req.body?.project_id;
  const paramProjectId = req.params?.projectId || req.params?.project_id;
  if (bodyProjectId) return Number(bodyProjectId);
  if (paramProjectId) return Number(paramProjectId);

  // For project routes using `/:id` directly (e.g. /projects/:id)
  if (req.baseUrl?.includes('/projects') && req.params?.id) {
    const directProjectId = Number(req.params.id);
    if (!isNaN(directProjectId)) {
      return directProjectId;
    }
  }

  // for task routes `:id`
  if (req.params?.id) {
    const id = Number(req.params.id);
    if (!isNaN(id)) {
      const taskRepo = AppDataSource.getRepository(Task);
      const task = await taskRepo.findOne({ where: { id } });
      if (task) return task.project_id;
    }
  }

  // for sprint routes param `sprintId` or `id` in sprint context
  const sprintId = req.params?.sprintId || (req.baseUrl?.includes("/sprints") ? req.params?.id : null);
  if (sprintId) {
    const sprint = await AppDataSource.getRepository(Sprint).findOne({ where: { id: Number(sprintId) } });
    if (sprint) return sprint.project_id;
  }

  return null;
}

export const requireProjectPermission =
  (permission: ProjectPermission) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as AuthenticatedRequest).user;
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      const projectId = await resolveProjectId(req);

      if (!projectId || isNaN(projectId)) {
        return res.status(400).json({
          message: "Project ID required",
        });
      }

      const memberRepo = AppDataSource.getRepository(ProjectMember);
      const permissionRepo = AppDataSource.getRepository(ProjectMemberPermission);

      const member = await memberRepo.findOne({
        where: { projectId: Number(projectId), userId: user.sub },
      });

      if (!member) {
        return res.status(403).json({ message: "Forbidden" });
      }

      // VIEW_PROJECT / VIEW_MEMBERS: mọi member đều được xem
      if (
        permission === ProjectPermission.VIEW_PROJECT ||
        permission === ProjectPermission.VIEW_MEMBERS
      ) {
        return next();
      }

      // Chủ dự án (owner) có toàn quyền
      if (member.role === ProjectRole.OWNER) {
        return next();
      }

      const hasPermission = await permissionRepo.findOne({
        where: { project_member_id: member.id, permission },
      });

      if (!hasPermission) {
        return res.status(403).json({ message: "Forbidden" });
      }

      next();
    } catch (error: any) {
      console.error("Permission check failed:", error);
      return res.status(500).json({
        message: "Permission check failed",
        error: error?.message ?? String(error),
      });
    }
  };