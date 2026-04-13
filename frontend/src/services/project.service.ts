import api from '../api/axiosInstance';
import type { ProjectRole } from '../types/project';
import { emitFavoriteProjectsUpdated } from '../utils/project-events';

export type Project = {
  id: number;
  name: string;
  description?: string | null;
  created_by: number;
  gitlabProjectId?: string | null;
  gitlabProjectUrl?: string | null;
  gitlabVisibility?: string | null;
  status?: string;
  memberRole?: string;
};

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';
export type GitlabVisibility = 'private' | 'internal' | 'public';

export type CreateProjectPayload = {
  name: string;
  description?: string;
  status?: ProjectStatus;
};

export type CreateGitlabProjectPayload = CreateProjectPayload & {
  visibility?: GitlabVisibility;
  initialize_with_readme?: boolean;
};

export type UpdateProjectPayload = {
  name?: string;
  description?: string;
  status?: ProjectStatus;
};

export type ProjectHealthTone = 'good' | 'warn' | 'bad';

export type ProjectWeeklyTrend = {
  week_start: string;
  score: number | null;
};

export type ProjectMemberHealthSummary = {
  user_id: number;
  full_name: string | null;
  email: string | null;
  role: ProjectRole;
  commits_last_30_days: number;
  active_days_last_30_days: number;
  open_merge_requests: number;
  merged_merge_requests: number;
  average_merge_time_hours: number;
  review_cycles_estimated: number;
  pending_review_over_24h: number;
  pending_review_over_48h: number;
  total_pipelines_last_30_days: number;
  success_rate: number;
  failed_pipelines: number;
  average_coverage: number;
  slow_pipelines: number;
  open_vulnerabilities: number;
  new_vulnerabilities_last_30_days: number;
  critical_or_high_open: number;
  fixed_vulnerabilities_this_month: number;
  average_open_to_fixed_days: number;
  overdue_vulnerabilities: number;
  completed_tasks_last_30_days: number;
  sprint_completion_rate: number;
  overdue_tasks: number;
  latest_weekly_score: number | null;
};

export type ProjectHealthInfo = {
  metrics_scope: 'project' | 'user';
  target_user_id: number | null;
  label: 'Tốt' | 'Cần chú ý' | 'Nguy cơ' | 'Không xác định';
  tone: ProjectHealthTone;
  insights: string[];
  weekly_trend: ProjectWeeklyTrend[];
};

export type ProjectMetrics = {
  project_id: number;
  last_synced_at: string | null;
  code_activity: {
    commits_last_30_days: number;
    active_days_last_30_days: number;
  };
  pipeline_quality: {
    total_pipelines_last_30_days: number;
    success_rate: number;
    failed_pipelines: number;
    average_coverage: number;
    slow_pipelines: number;
  };
  merge_request: {
    open_merge_requests: number;
    merged_merge_requests: number;
    average_merge_time_hours: number;
    review_cycles_estimated: number;
    pending_review_over_24h: number;
    pending_review_over_48h: number;
  };
  security: {
    open_vulnerabilities: number;
    new_vulnerabilities_last_30_days: number;
    critical_or_high_open: number;
    fixed_vulnerabilities_this_month: number;
    average_open_to_fixed_days: number;
    overdue_vulnerabilities: number;
  };
  delivery: {
    completed_tasks_last_30_days: number;
    sprint_completion_rate: number;
    overdue_tasks: number;
  };
  quality: {
    latest_weekly_score: number | null;
    average_weekly_score: number | null;
  };
  group_scores: {
    code_activity_score: number;
    pipeline_quality_score: number;
    review_effectiveness_score: number;
    security_delivery_score: number;
    overall_score: number | null;
  };
  health: ProjectHealthInfo;
  member_summary?: ProjectMemberHealthSummary[];
};

export type RotateProjectAccessTokenPayload = {
  scopes?: string[];
  access_level?: number;
  expires_days?: number | null;
};

export type RotateProjectAccessTokenResponse = {
  project_id: number;
  repo_id: string;
  token_expires_at: string | null;
  message: string;
};

export type ProjectAccessTokenInfo = {
  has_token: boolean;
  access_token: string | null;
  token_expires_at: string | null;
  repo_id: string | null;
};

export type GitlabRepositorySummary = {
  id: number;
  name: string;
  path_with_namespace: string;
  web_url: string;
  visibility?: string;
  default_branch?: string | null;
};

export type AddProjectMemberPayload = {
  user_id: number;
  role: ProjectRole;
};

export type UpdateProjectMemberRolePayload = {
  role: ProjectRole;
};

export type ProjectMember = {
  id: number;
  projectId: number;
  userId: number;
  role: ProjectRole;
  joinedAt: string;
  user?: {
    id?: number;
    full_name?: string;
    email?: string;
    avatar_url?: string;
  };
  userName?: string;
  email?: string;
  avatar_url?: string;
};

export type ProjectActivityActor = {
  user_id: number | null;
  name: string | null;
  username: string | null;
  email: string | null;
  avatar_url: string | null;
};

export type ProjectActivityCommit = {
  ref: string | null;
  action: string | null;
  ref_type: string | null;
  title: string | null;
  count: number | null;
  from: string | null;
  to: string | null;
};

export type ProjectActivity = {
  id: number;
  project_id: number;
  source: 'INTERNAL' | 'GITLAB';
  type: string;
  action: string;
  entity_type: string;
  entity_id: string;
  target_iid?: string | null;
  target_title?: string | null;
  /** GitLab Note events: links comment to issue/MR/snippet on GitLab. */
  gitlab_note?: {
    id: string;
    noteable_type: string | null;
    noteable_iid: string | null;
  } | null;
  occurred_at: string;
  actor: ProjectActivityActor;
  commit?: ProjectActivityCommit;
};

export type AdminProjectOverview = {
  id: number;
  name: string;
  description?: string | null;
  status?: string;
  created_by: number;
  createdAt?: string;
  updatedAt?: string;
  gitlabProjectId?: string | null;
  gitlabProjectUrl?: string | null;
  memberCount: number;
  ownerCount: number;
  creator?: {
    id: number;
    email: string;
    full_name: string;
  } | null;
};

class ProjectService {
  async createProject(payload: CreateProjectPayload): Promise<Project> {
    const response = await api.post<Project>('/projects', payload);
    return response.data;
  }

  async createGitlabProject(payload: CreateGitlabProjectPayload): Promise<Project> {
    const response = await api.post<Project>('/projects/gitlab', payload);
    return response.data;
  }

  async getProjects(): Promise<Project[]> {
    const response = await api.get<Project[]>('/projects');
    return response.data;
  }

  async getAdminProjects(): Promise<AdminProjectOverview[]> {
    const response = await api.get<AdminProjectOverview[]>('/projects/admin/list');
    return response.data;
  }

  async getFavoriteProjects(): Promise<Project[]> {
    const response = await api.get<Project[]>('/projects/favorites');
    return response.data;
  }

  async getProjectMetrics(projectId: number): Promise<ProjectMetrics> {
    const response = await api.get<ProjectMetrics>(`/projects/${projectId}/metrics`);
    return response.data;
  }

  async getProjectHealth(projectId: number, userId?: number): Promise<ProjectMetrics> {
    const response = await api.get<ProjectMetrics>(`/projects/${projectId}/metrics`, {
      params: userId ? { userId } : undefined,
    });
    return response.data;
  }

  async addFavoriteProject(projectId: number): Promise<Project[]> {
    const response = await api.post<Project[]>(`/projects/${projectId}/favorite`);
    emitFavoriteProjectsUpdated({ favorites: response.data });
    return response.data;
  }

  async removeFavoriteProject(projectId: number): Promise<Project[]> {
    const response = await api.delete<Project[]>(`/projects/${projectId}/favorite`);
    emitFavoriteProjectsUpdated({ favorites: response.data });
    return response.data;
  }

  async getProjectById(projectId: number): Promise<Project> {
    const response = await api.get<Project>(`/projects/${projectId}`);
    return response.data;
  }

  async updateProject(projectId: number, payload: UpdateProjectPayload): Promise<Project> {
    const response = await api.put<Project>(`/projects/${projectId}`, payload);
    return response.data;
  }

  async deleteProject(projectId: number): Promise<void> {
    await api.delete(`/projects/${projectId}`);
  }

  async leaveProject(projectId: number, nextOwnerUserId?: number): Promise<ProjectMember> {
    const response = await api.delete<ProjectMember>(`/projects/${projectId}/leave`, {
      params: Number.isFinite(nextOwnerUserId) && nextOwnerUserId
        ? { nextOwnerUserId }
        : undefined,
    });
    return response.data;
  }

  async getProjectMembers(projectId: number): Promise<ProjectMember[]> {
    const response = await api.get<ProjectMember[]>(`/projects/${projectId}/members`);
    return response.data;
  }

  async addProjectMember(projectId: number, payload: AddProjectMemberPayload): Promise<ProjectMember> {
    const response = await api.post<ProjectMember>(`/projects/${projectId}/members`, payload);
    return response.data;
  }

  async updateProjectMemberRole(projectId: number, userId: number, payload: UpdateProjectMemberRolePayload): Promise<ProjectMember> {
    const response = await api.put<ProjectMember>(`/projects/${projectId}/members/${userId}`, payload);
    return response.data;
  }

  async removeProjectMember(projectId: number, userId: number): Promise<ProjectMember> {
    const response = await api.delete<ProjectMember>(`/projects/${projectId}/members/${userId}`);
    return response.data;
  }

  async getMyPermissions(projectId: number): Promise<string[]> {
    const response = await api.get<string[]>(`/projects/${projectId}/my-permissions`);
    return response.data;
  }

  async getProjectActivities(projectId: number): Promise<ProjectActivity[]> {
    const response = await api.get<ProjectActivity[]>(`/projects/${projectId}/activities`);
    return response.data;
  }

  async rotateGitlabAccessToken(projectId: number, payload: RotateProjectAccessTokenPayload = {}): Promise<RotateProjectAccessTokenResponse> {
    const response = await api.post<RotateProjectAccessTokenResponse>(`/projects/${projectId}/gitlab/access-token`, payload);
    return response.data;
  }

  async getGitlabAccessToken(projectId: number): Promise<ProjectAccessTokenInfo> {
    const response = await api.get<ProjectAccessTokenInfo>(`/projects/${projectId}/gitlab/access-token`);
    return response.data;
  }

  async getGitlabRepositories(projectId: number): Promise<GitlabRepositorySummary[]> {
    const response = await api.get<GitlabRepositorySummary[]>(`/projects/${projectId}/gitlab/repositories`);
    return response.data;
  }

  async getLinkedGitlabRepository(projectId: number): Promise<GitlabRepositorySummary | null> {
    try {
      const response = await api.get<GitlabRepositorySummary>(`/projects/${projectId}/gitlab/repository`);
      return response.data;
    } catch (error: any) {
      if (error?.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async linkGitlabRepository(projectId: number, repoId: string): Promise<Project> {
    const response = await api.put<Project>(`/projects/${projectId}/gitlab/repository`, { repo_id: repoId });
    return response.data;
  }
}

export const projectService = new ProjectService();
