import { Request, Response, NextFunction } from "express";
import { AppDataSource } from "../config/database";
import { AuthenticatedRequest } from "./auth.middleware";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { Sprint } from "../models/sprint.model";
import { Task } from "../models/task.model";
import { Project } from "../models/project.model";
import { User, UserRole } from "../models/user.model";

const ADMIN_BYPASS_PERMISSIONS = new Set<ProjectPermission>([
  ProjectPermission.VIEW_PROJECT,
  ProjectPermission.VIEW_MEMBERS,
  ProjectPermission.MANAGE_MEMBER,
  ProjectPermission.MANAGE_PERMISSIONS,
]);

function getDefaultPermissionsForRole(role: ProjectRole): ProjectPermission[] {
  switch (role) {
    case ProjectRole.OWNER:
      return [
        ProjectPermission.VIEW_PROJECT,
        ProjectPermission.VIEW_MEMBERS,
        ProjectPermission.MANAGE_PERMISSIONS,
        ProjectPermission.VIEW_TASK,
        ProjectPermission.CREATE_TASK,
        ProjectPermission.UPDATE_TASK,
        ProjectPermission.DELETE_TASK,
        ProjectPermission.CREATE_SPRINT,
        ProjectPermission.UPDATE_SPRINT,
        ProjectPermission.DELETE_SPRINT,
        ProjectPermission.REVIEW_MR,
        ProjectPermission.MERGE_MR,
        ProjectPermission.VIEW_QUALITY_SCORE,
        ProjectPermission.VIEW_SECURITY,
        ProjectPermission.DELETE_PROJECT,
      ];
    case ProjectRole.MENTOR:
      return [
        ProjectPermission.VIEW_PROJECT,
        ProjectPermission.VIEW_MEMBERS,
        ProjectPermission.CREATE_TASK,
        ProjectPermission.UPDATE_TASK,
        ProjectPermission.DELETE_TASK,
        ProjectPermission.VIEW_TASK,
        ProjectPermission.REVIEW_MR,
        ProjectPermission.MERGE_MR,
        ProjectPermission.VIEW_QUALITY_SCORE,
        ProjectPermission.VIEW_SECURITY,
        ProjectPermission.CREATE_SPRINT,
        ProjectPermission.UPDATE_SPRINT,
        ProjectPermission.DELETE_SPRINT,
      ];
    case ProjectRole.DEVELOPER:
      return [
        ProjectPermission.VIEW_PROJECT,
        ProjectPermission.VIEW_MEMBERS,
        ProjectPermission.VIEW_TASK,
        ProjectPermission.UPDATE_TASK,
        ProjectPermission.VIEW_QUALITY_SCORE,
        ProjectPermission.VIEW_SECURITY,
      ];
    case ProjectRole.VIEWER:
      return [
        ProjectPermission.VIEW_PROJECT,
        ProjectPermission.VIEW_TASK,
        ProjectPermission.VIEW_QUALITY_SCORE,
      ];
    default:
      return [ProjectPermission.VIEW_PROJECT];
  }
}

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

export const requireProjectCreator =
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as AuthenticatedRequest).user;
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      if (String(user.role || "").toLowerCase() === "admin") {
        return next();
      }

      const projectId = await resolveProjectId(req);
      if (!projectId || isNaN(projectId)) {
        return res.status(400).json({ message: "Project ID required" });
      }

      const project = await AppDataSource.getRepository(Project).findOne({
        where: { id: Number(projectId) },
        select: ["id", "created_by"],
      });

      if (!project) {
        return res.status(404).json({ message: "Project not found" });
      }

      if (project.created_by !== user.sub) {
        return res.status(403).json({ message: "Only project creator can perform this action" });
      }

      return next();
    } catch (error: any) {
      console.error("Project creator check failed:", error);
      return res.status(500).json({
        message: "Project creator check failed",
        error: error?.message ?? String(error),
      });
    }
  };

export const requireProjectPermission =
  (permission: ProjectPermission) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as AuthenticatedRequest).user;
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      // Check if user is admin: first check token role (fast), then verify with database (accurate)
      let isTokenAdmin = String(user.role || "").toLowerCase() === "admin";
      
      if (isTokenAdmin) {
        // Verify admin status with database to ensure consistency
        const userRepo = AppDataSource.getRepository(User);
        const userRecord = await userRepo.findOneBy({ id: user.sub });
        if (userRecord && userRecord.role === UserRole.ADMIN) {
          return next();
        }
      }

      const projectId = await resolveProjectId(req);

      if (!projectId || isNaN(projectId)) {
        return res.status(400).json({
          message: "Project ID required",
        });
      }

      const isAdmin = String(user.role || "").toLowerCase() === "admin";
      if (isAdmin && ADMIN_BYPASS_PERMISSIONS.has(permission)) {
        return next();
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

      // Tự động backfill quyền mặc định theo role cho member cũ.
      const currentPermissions = await permissionRepo.find({
        where: { project_member_id: member.id },
      });
      const currentSet = new Set(currentPermissions.map((p) => p.permission));
      const defaultPermissions = getDefaultPermissionsForRole(member.role);
      const missingDefaults = defaultPermissions.filter((p) => !currentSet.has(p));

      if (missingDefaults.length > 0) {
        await permissionRepo.save(
          missingDefaults.map((permission) =>
            permissionRepo.create({
              project_member_id: member.id,
              permission,
            }),
          ),
        );
        for (const permissionName of missingDefaults) {
          currentSet.add(permissionName);
        }
      }

      if (!currentSet.has(permission)) {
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