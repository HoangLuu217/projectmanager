import { Request, Response, NextFunction } from "express";
import { AppDataSource } from "../config/database";
import { AuthenticatedRequest } from "./auth.middleware";

export const requireProjectPermission =
  (permission: string) =>
  async (req: Request, res: Response, next: NextFunction) => {

    try {

      const user = (req as AuthenticatedRequest).user;

      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      const projectId =
        req.body.project_id ||
        req.params.projectId ||
        req.params.project_id;

      if (!projectId) {
        return res.status(400).json({
          message: "Project ID required",
        });
      }

      const result = await AppDataSource.query(
        `
        DECLARE @res BIT;

        EXEC sp_HasProjectPermission
          @userId = @0,
          @projectId = @1,
          @permission = @2,
          @result = @res OUTPUT;

        SELECT @res as hasPermission;
        `,
        [user.sub, Number(projectId), permission]
      );

      if (!result[0]?.hasPermission) {
        return res.status(403).json({
          message: "Forbidden",
        });
      }

      next();

    } catch {
      return res.status(500).json({
        message: "Permission check failed",
      });
    }
  };