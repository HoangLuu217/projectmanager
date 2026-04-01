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

export interface ProjectActivityLogDto {
  id: number;
  project_id: number;
  source: "INTERNAL" | "GITLAB";
  type: string;
  action: string;
  entity_type: string;
  entity_id: string;
  occurred_at: Date;
  actor: {
    user_id: number | null;
    name: string | null;
    username: string | null;
    email: string | null;
    avatar_url: string | null;
  };
  commit?: {
    ref: string | null;
    action: string | null;
    ref_type: string | null;
    title: string | null;
    count: number | null;
    from: string | null;
    to: string | null;
  };
}

const isGitlabBotAccount = (username: string | null, name: string | null): boolean => {
  const normalizedUsername = (username ?? "").toLowerCase();
  const normalizedName = (name ?? "").toLowerCase();

  return (
    normalizedUsername.includes("_bot_") ||
    normalizedUsername.endsWith("_bot") ||
    normalizedName === "****"
  );
};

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

  static async getByProject(projectId: number): Promise<ProjectActivityLogDto[]> {
    const repo = AppDataSource.getRepository(ProjectActivity);
    const activities = await repo.find({
      where: { project_id: projectId },
      order: { id: "DESC" },
      relations: ["user"],
    });

    const mapped = activities.map((activity) => {
      const payload = activity.gitlab_payload as
        | {
            author?: { name?: string; username?: string; avatar_url?: string };
            author_username?: string;
            push_data?: {
              ref?: string;
              action?: string;
              ref_type?: string;
              commit_title?: string;
              commit_count?: number;
              commit_from?: string;
              commit_to?: string;
            };
          }
        | null
        | undefined;
      const gitlabName = payload?.author?.name ?? null;
      const gitlabUsername = payload?.author?.username ?? payload?.author_username ?? null;
      const pushData = payload?.push_data;
      const isBot = isGitlabBotAccount(gitlabUsername, gitlabName);
      const normalizedType = String(activity.type ?? '').toUpperCase();
      const normalizedAction = String(activity.gitlab_action_name ?? '').trim();
      const action =
        activity.source === "INTERNAL" && normalizedType === "CREATE_PROJECT"
          ? "Create project"
          : normalizedAction || activity.description || activity.type;

      return {
        id: activity.id,
        project_id: activity.project_id,
        source: activity.source,
        type: activity.type,
        action,
        entity_type: activity.entity_type,
        entity_id: activity.entity_id,
        occurred_at: activity.gitlab_created_at ?? activity.created_at,
        actor: {
          user_id: activity.user_id ?? null,
          name: activity.user?.full_name ?? (isBot ? "GitLab Bot" : gitlabName),
          username: gitlabUsername,
          email: activity.user?.email ?? null,
          avatar_url: activity.user?.avatar_url ?? payload?.author?.avatar_url ?? null,
        },
        commit: pushData
          ? {
              ref: pushData.ref ?? null,
              action: pushData.action ?? null,
              ref_type: pushData.ref_type ?? null,
              title: pushData.commit_title ?? null,
              count: typeof pushData.commit_count === "number" ? pushData.commit_count : null,
              from: pushData.commit_from ?? null,
              to: pushData.commit_to ?? null,
            }
          : undefined,
      };
    });

    return mapped.sort((a, b) => {
      const timeA = new Date(a.occurred_at).getTime();
      const timeB = new Date(b.occurred_at).getTime();
      return timeB - timeA;
    });
  }

  static async getUnifiedByProject(projectId: number) {
    // Backward-compatible method name: now everything is in one table.
    return this.getByProject(projectId);
  }
}

