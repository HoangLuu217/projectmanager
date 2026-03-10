import { Request, Response, NextFunction } from "express";
import { AppDataSource } from "../config/database";
import { AuthenticatedRequest } from "./auth.middleware";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";

export const requireProjectPermission =
  (permission: ProjectPermission) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as AuthenticatedRequest).user;
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      const projectId =
        req.body?.project_id ||
        req.params.projectId ||
        req.params.project_id ||
        req.params.id;

      if (!projectId) {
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