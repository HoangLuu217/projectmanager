import { AppDataSource } from "../config/database";
import { ProjectActivity } from "../models/project-activity.model";

export type ProjectActivityType =
  | "CREATE_PROJECT"
  | "UPDATE_PROJECT"
  | "DELETE_PROJECT"
  | "ADD_MEMBER"
  | "REMOVE_MEMBER"
  | "UPDATE_MEMBER_ROLE"
  | "GRANT_PERMISSION"
  | "REVOKE_PERMISSION";

export interface LogProjectActivityParams {
  projectId: number;
  userId: number;
  type: ProjectActivityType;
  entityType: string;
  entityId: string | number;
  description?: string | null;
}

export class ProjectActivityService {
  static async log(params: LogProjectActivityParams) {
    const repo = AppDataSource.getRepository(ProjectActivity);

    const activity = repo.create({
      project_id: params.projectId,
      user_id: params.userId,
      source: "INTERNAL",
      type: params.type,
      entity_type: params.entityType,
      entity_id: String(params.entityId),
      description: params.description ?? null,
    });

    return repo.save(activity);
  }

  static async getByProject(projectId: number) {
    const repo = AppDataSource.getRepository(ProjectActivity);
    return repo.find({
      where: { project_id: projectId },
      order: { created_at: "DESC" },
      relations: ["user"],
    });
  }

  static async getUnifiedByProject(projectId: number) {
    // Backward-compatible method name: now everything is in one table.
    return this.getByProject(projectId);
  }
}

