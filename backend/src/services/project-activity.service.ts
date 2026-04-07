import { AppDataSource } from "../config/database";
import { ProjectActivity } from "../models/project-activity.model";

export type ProjectActivityType =
  | "CREATE_PROJECT"
  | "UPDATE_PROJECT"
  | "DELETE_PROJECT"
  | "ADD_MEMBER"
  | "ADD_TEAM_MEMBER"
  | "REMOVE_MEMBER"
  | "REMOVE_TEAM_MEMBER"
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
  target_iid?: string | null;
  target_title?: string | null;
  /** Present for GitLab "commented on" / Note events when payload includes `note`. */
  gitlab_note?: {
    id: string;
    noteable_type: string | null;
    noteable_iid: string | null;
  } | null;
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

const safeJsonParse = (value: string | null): unknown => {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    return null;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
};

const formatDisplayValue = (value: unknown): string => {
  if (value === null || typeof value === "undefined" || value === "") return "empty";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
};

const formatProjectFieldLabel = (field?: string): string => {
  const fieldMap: Record<string, string> = {
    name: "project name",
    description: "description",
    status: "status",
    gitlabProjectId: "GitLab project ID",
    gitlabProjectUrl: "GitLab project URL",
  };
  return fieldMap[field ?? ""] ?? String(field ?? "field");
};

const normalizeProjectChanges = (payload: {
  changes?: unknown;
} | null): Array<{ field?: string; label?: string; from?: unknown; to?: unknown; from_preview?: string | null; to_preview?: string | null }> => {
  const raw = payload?.changes;
  if (!raw) return [];

  if (Array.isArray(raw)) {
    return raw as Array<{ field?: string; label?: string; from?: unknown; to?: unknown; from_preview?: string | null; to_preview?: string | null }>;
  }

  if (typeof raw === "object") {
    return Object.entries(raw as Record<string, { from?: unknown; to?: unknown }>).map(([field, change]) => ({
      field,
      from: change?.from,
      to: change?.to,
    }));
  }

  return [];
};

const buildInternalAction = (type: string, description: string | null): string => {
  const payload = safeJsonParse(description) as
    | {
        target_user?: { id?: number; name?: string | null; email?: string | null };
        user_id?: number;
        role?: string;
        role_change?: { from?: string | null; to?: string | null };
        from?: string | null;
        to?: string | null;
        permission?: string;
        changes?: unknown;
      }
    | null;

  const normalizedType = String(type ?? "").toUpperCase();

  if (normalizedType === "CREATE_PROJECT") return "Created project";

  if (normalizedType === "UPDATE_PROJECT") {
    const changes = normalizeProjectChanges(payload);
    if (changes.length > 0) {
      const changeSummary = changes
        .slice(0, 3)
        .map((change) => {
          const label = change.label ?? formatProjectFieldLabel(change.field);
          if ((change.field ?? "").toLowerCase() === "description") {
            return `${label} updated`;
          }
          const fromValue = change.from_preview ?? formatDisplayValue(change.from);
          const toValue = change.to_preview ?? formatDisplayValue(change.to);
          return `${label}: ${fromValue} -> ${toValue}`;
        })
        .join("; ");
      const hiddenCount = Math.max(changes.length - 3, 0);
      return hiddenCount > 0
        ? `Updated project (${changeSummary}; +${hiddenCount} more)`
        : `Updated project (${changeSummary})`;
    }
    return "Updated project";
  }

  if (normalizedType === "ADD_MEMBER") {
    const target = payload?.target_user ?? { id: payload?.user_id };
    const targetText = target?.name || target?.email || `User #${target?.id ?? "unknown"}`;
    return `Added member ${targetText}${payload?.role ? ` as ${payload.role}` : ""}`;
  }

  if (normalizedType === "ADD_TEAM_MEMBER") {
    const target = payload?.target_user ?? { id: payload?.user_id };
    const targetText = target?.name || target?.email || `User #${target?.id ?? "unknown"}`;
    const teamName =
      payload && typeof payload === "object" && "team_name" in payload
        ? String((payload as Record<string, unknown>).team_name ?? "").trim()
        : "";
    return teamName
      ? `Added ${targetText} to team ${teamName}`
      : `Added ${targetText} to team`;
  }

  if (normalizedType === "UPDATE_MEMBER_ROLE") {
    const target = payload?.target_user ?? { id: payload?.user_id };
    const targetText = target?.name || target?.email || `User #${target?.id ?? "unknown"}`;
    const fromRole = payload?.role_change?.from ?? payload?.from ?? "unknown";
    const toRole = payload?.role_change?.to ?? payload?.to ?? "unknown";
    return `Updated role for ${targetText}: ${fromRole} -> ${toRole}`;
  }

  if (normalizedType === "REMOVE_MEMBER") {
    const target = payload?.target_user ?? { id: payload?.user_id };
    const targetText = target?.name || target?.email || `User #${target?.id ?? "unknown"}`;
    return `Removed member ${targetText}${payload?.role ? ` (${payload.role})` : ""}`;
  }

  if (normalizedType === "REMOVE_TEAM_MEMBER") {
    const target = payload?.target_user ?? { id: payload?.user_id };
    const targetText = target?.name || target?.email || `User #${target?.id ?? "unknown"}`;
    const teamName =
      payload && typeof payload === "object" && "team_name" in payload
        ? String((payload as Record<string, unknown>).team_name ?? "").trim()
        : "";
    return teamName
      ? `Removed ${targetText} from team ${teamName}`
      : `Removed ${targetText} from team`;
  }

  if (normalizedType === "GRANT_PERMISSION") {
    const target = payload?.target_user ?? { id: payload?.user_id };
    const targetText = target?.name || target?.email || `User #${target?.id ?? "unknown"}`;
    return `Granted permission ${payload?.permission ?? "unknown"} to ${targetText}`;
  }

  if (normalizedType === "REVOKE_PERMISSION") {
    const target = payload?.target_user ?? { id: payload?.user_id };
    const targetText = target?.name || target?.email || `User #${target?.id ?? "unknown"}`;
    return `Revoked permission ${payload?.permission ?? "unknown"} from ${targetText}`;
  }

  return description || type;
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
            target_iid?: number | string;
            target_title?: string;
            note?: {
              id?: number | string;
              noteable_type?: string | null;
              noteable_iid?: number | string | null;
            };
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
      const targetIidRaw = payload?.target_iid;
      const targetIid = targetIidRaw == null ? null : String(targetIidRaw);
      const targetTitle = payload?.target_title ?? null;
      const rawNote = payload?.note;
      const gitlab_note =
        rawNote != null && rawNote.id != null
          ? {
              id: String(rawNote.id),
              noteable_type: rawNote.noteable_type ?? null,
              noteable_iid:
                rawNote.noteable_iid != null
                  ? String(rawNote.noteable_iid)
                  : targetIid,
            }
          : null;
      const isBot = isGitlabBotAccount(gitlabUsername, gitlabName);
      const normalizedType = String(activity.type ?? '').toUpperCase();
      const normalizedAction = String(activity.gitlab_action_name ?? '').trim();
      const action =
        activity.source === "INTERNAL"
          ? buildInternalAction(normalizedType, activity.description)
          : (normalizedAction || activity.description || activity.type);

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
        target_iid: targetIid,
        target_title: targetTitle,
        gitlab_note,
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

